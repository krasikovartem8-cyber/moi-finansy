"""
Продвинутый локальный OCR для чеков — Tesseract + предобработка изображений.
Работает за 1–3 сек, без интернета.

Установка:
  pip install pytesseract Pillow

Tesseract на Windows:
  1. Скачать: https://github.com/UB-Mannheim/tesseract/wiki
  2. При установке отметить «Russian» (rus)
  3. Путь по умолчанию: C:\\Program Files\\Tesseract-OCR\\tesseract.exe
"""

import re
import logging
import base64
import io
import os
import sys
from typing import Optional, Dict, Any, List, Tuple
from datetime import datetime

logger = logging.getLogger(__name__)

# ══════════════════════════════════════════════════════════════
#  Инициализация Tesseract
# ══════════════════════════════════════════════════════════════
TESSERACT_AVAILABLE = False
PILLOW_AVAILABLE = False

try:
    from PIL import Image, ImageEnhance, ImageFilter, ImageOps
    PILLOW_AVAILABLE = True
except ImportError:
    logger.info("Pillow not installed: pip install Pillow")

try:
    import pytesseract
    TESSERACT_AVAILABLE = True
except ImportError:
    logger.info("pytesseract not installed: pip install pytesseract")

# Автопоиск tesseract.exe на Windows
if sys.platform == "win32" and TESSERACT_AVAILABLE:
    _candidates = [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "Tesseract-OCR", "tesseract.exe"),
    ]
    # Также ищем через PATH
    _path_dirs = os.environ.get("PATH", "").split(os.pathsep)
    for d in _path_dirs:
        p = os.path.join(d, "tesseract.exe")
        if os.path.isfile(p):
            _candidates.insert(0, p)
            break
    for p in _candidates:
        if os.path.isfile(p):
            pytesseract.pytesseract.tesseract_cmd = p
            logger.info("Tesseract found: %s", p)
            break

_TESSERACT_LANG = None

def _get_lang() -> str:
    """Определить доступные языки Tesseract (кеширование)."""
    global _TESSERACT_LANG
    if _TESSERACT_LANG:
        return _TESSERACT_LANG
    try:
        langs = pytesseract.get_languages()
        _TESSERACT_LANG = "rus+eng" if "rus" in langs else "eng"
    except Exception:
        _TESSERACT_LANG = "eng"
    return _TESSERACT_LANG


def is_available() -> bool:
    """Проверка, доступен ли локальный OCR."""
    if not TESSERACT_AVAILABLE or not PILLOW_AVAILABLE:
        return False
    try:
        pytesseract.get_tesseract_version()
        return True
    except Exception:
        return False


# ══════════════════════════════════════════════════════════════
#  Предобработка изображения (ключ к хорошему OCR)
# ══════════════════════════════════════════════════════════════

def _preprocess_receipt(img: "Image.Image") -> List["Image.Image"]:
    """
    Создаёт несколько вариантов предобработки — OCR запускается по каждому,
    выбирается лучший результат.
    """
    variants = []

    # 0. Конвертируем в RGB если нужно
    if img.mode == "RGBA":
        bg = Image.new("RGB", img.size, (255, 255, 255))
        bg.paste(img, mask=img.split()[3])
        img = bg
    elif img.mode != "RGB":
        img = img.convert("RGB")

    # 1. Масштабирование (чеки бывают мелкие)
    w, h = img.size
    if max(w, h) < 1200:
        scale = 1200 / max(w, h)
        img = img.resize((int(w * scale), int(h * scale)), Image.LANCZOS)
    elif max(w, h) > 4000:
        scale = 4000 / max(w, h)
        img = img.resize((int(w * scale), int(h * scale)), Image.LANCZOS)

    # --- Вариант A: Оттенки серого + контраст + резкость ---
    gray = ImageOps.grayscale(img)
    enhanced = ImageEnhance.Contrast(gray).enhance(1.8)
    enhanced = ImageEnhance.Sharpness(enhanced).enhance(2.0)
    variants.append(enhanced)

    # --- Вариант B: Бинаризация (чёрно-белое) ---
    bw = enhanced.point(lambda x: 0 if x < 140 else 255, "1")
    variants.append(bw)

    # --- Вариант C: Адаптивный контраст (инверсия если тёмный фон) ---
    gray2 = ImageOps.grayscale(img)
    # Если средняя яркость < 128 — инвертируем (белый текст на тёмном)
    pixels = list(gray2.getdata())
    avg_brightness = sum(pixels) / len(pixels) if pixels else 128
    if avg_brightness < 100:
        gray2 = ImageOps.invert(gray2)
    enhanced2 = ImageEnhance.Contrast(gray2).enhance(2.2)
    enhanced2 = ImageEnhance.Sharpness(enhanced2).enhance(1.5)
    # Удаляем шум
    enhanced2 = enhanced2.filter(ImageFilter.MedianFilter(size=3))
    variants.append(enhanced2)

    # --- Вариант D: Сильная бинаризация с высоким порогом ---
    bw2 = ImageOps.grayscale(img)
    bw2 = ImageEnhance.Contrast(bw2).enhance(2.5)
    bw2 = bw2.point(lambda x: 0 if x < 160 else 255, "1")
    variants.append(bw2)

    return variants


# ══════════════════════════════════════════════════════════════
#  Основная функция OCR
# ══════════════════════════════════════════════════════════════

def ocr_receipt_base64(image_base64: str) -> Dict[str, Any]:
    """
    Распознать чек из base64 изображения.
    Делает несколько проходов с разной предобработкой,
    выбирает лучший результат.
    """
    if not TESSERACT_AVAILABLE or not PILLOW_AVAILABLE:
        return {"error": "pytesseract/Pillow not installed"}

    try:
        raw = base64.b64decode(image_base64)
        img = Image.open(io.BytesIO(raw))
        lang = _get_lang()

        # Несколько вариантов предобработки
        variants = _preprocess_receipt(img)

        best_result = None
        best_score = -1
        all_texts = []

        for i, variant_img in enumerate(variants):
            try:
                # Tesseract с настройками для чеков
                custom_config = r"--oem 3 --psm 6"  # LSTM + блок текста
                text = pytesseract.image_to_string(variant_img, lang=lang, config=custom_config)
                text = text.strip()
                if not text or len(text) < 5:
                    continue

                all_texts.append(text)
                parsed = _parse_receipt_text(text)
                score = _score_result(parsed)

                logger.info("OCR variant %d: %d chars, score=%d, amount=%s",
                            i, len(text), score, parsed.get("amount"))

                if score > best_score:
                    best_score = score
                    best_result = parsed

                # Если нашли хороший результат — не продолжаем
                if score >= 8:
                    break
            except Exception as e:
                logger.warning("OCR variant %d error: %s", i, e)

        if best_result and best_score > 0:
            best_result["ocr_score"] = best_score
            return best_result

        # Если ни один вариант не дал результата — возвращаем сырой текст
        if all_texts:
            combined_text = max(all_texts, key=len)
            return {
                "error": "low_quality",
                "message": "Текст распознан, но данные чека не удалось извлечь. Попробуйте чёткое фото.",
                "raw_text": combined_text[:800]
            }

        return {"error": "No text recognized", "message": "Текст на чеке не распознан. Попробуйте другое фото."}

    except Exception as e:
        logger.warning("Local OCR error: %s", e)
        return {"error": str(e)[:200], "message": "Ошибка при распознавании чека."}


def _score_result(parsed: Dict[str, Any]) -> int:
    """Оценивает качество распознавания (0-10)."""
    score = 0
    if "error" in parsed:
        return 0
    if parsed.get("amount"):
        score += 4  # Сумма — самое важное
    if parsed.get("date") and parsed["date"] != datetime.now().strftime("%Y-%m-%d"):
        score += 2  # Реальная дата с чека
    if parsed.get("merchant"):
        score += 2
    if parsed.get("items"):
        score += min(len(parsed["items"]), 2)  # До +2 за товары
    return score


# ══════════════════════════════════════════════════════════════
#  Парсинг текста чека (русские и английские чеки)
# ══════════════════════════════════════════════════════════════

# Слова которые НЕ являются названиями товаров/магазинов
_SKIP_WORDS = {
    'чек', 'кассовый', 'фискальный', 'receipt', 'check', 'кассир', 'cashier',
    'итого', 'итог', 'total', 'сумма', 'всего', 'оплата', 'наличные', 'безнал',
    'сдача', 'нал', 'visa', 'mastercard', 'мир', 'карта', 'card',
    'спасибо', 'thanks', 'фн', 'фд', 'фп', 'инн', 'кпп', 'огрн',
    'ндс', 'nds', 'налог', 'tax', 'приход', 'номер', 'смена', 'документ',
}

# Ключевые слова итоговой суммы (по приоритету)
_TOTAL_KEYWORDS = [
    r'итого',
    r'итог\b',
    r'к\s*оплате',
    r'total',
    r'всего',
    r'сумма',
    r'оплата',
    r'amount',
]


def _parse_receipt_text(text: str) -> Dict[str, Any]:
    """Парсит текст чека — ищет сумму, дату, магазин, товары."""
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    if not lines:
        return {"error": "empty", "message": "Пустой текст."}

    result: Dict[str, Any] = {}

    # ═══ 1. СУММА ═══
    amount = _extract_amount(text, lines)
    if amount is not None:
        result["amount"] = round(amount, 2)

    # ═══ 2. ДАТА ═══
    date_str = _extract_date(text)
    result["date"] = date_str or datetime.now().strftime("%Y-%m-%d")

    # ═══ 3. МАГАЗИН ═══
    merchant = _extract_merchant(lines)
    if merchant:
        result["merchant"] = merchant

    # ═══ 4. ТОВАРЫ / ПОЗИЦИИ ═══
    items = _extract_items(lines)
    if items:
        result["items"] = items[:25]

    # ═══ 5. Сырой текст для отладки ═══
    result["raw_text"] = text[:600]

    # Оценка: если ничего не нашли
    if "amount" not in result and "merchant" not in result and not items:
        result["error"] = "low_quality"
        result["message"] = "Текст распознан, но данные чека не удалось извлечь."

    return result


def _extract_amount(text: str, lines: List[str]) -> Optional[float]:
    """Извлекает итоговую сумму из чека."""

    # Шаг 1: Ищем строку с ключевым словом «ИТОГО» и числом рядом
    for keyword in _TOTAL_KEYWORDS:
        pattern = rf'{keyword}\s*[=:.]?\s*(\d[\d\s.,]*\d|\d)'
        matches = re.findall(pattern, text, re.IGNORECASE)
        if matches:
            # Берём последнее совпадение (итого обычно внизу)
            raw = matches[-1].replace(" ", "").replace(",", ".")
            # Убираем точку в конце если есть
            raw = raw.rstrip(".")
            try:
                val = float(raw)
                if 0.01 < val < 10_000_000:
                    return val
            except ValueError:
                pass

    # Шаг 2: Ищем «= ЧИСЛО» или «: ЧИСЛО» в конце строки
    for line in reversed(lines):
        m = re.search(r'[=:]\s*(\d[\d\s.,]*\d)', line)
        if m:
            raw = m.group(1).replace(" ", "").replace(",", ".")
            try:
                val = float(raw)
                if 0.50 < val < 10_000_000:
                    return val
            except ValueError:
                pass

    # Шаг 3: Ищем число с символом валюты
    currency_matches = re.findall(r'(\d[\d\s.,]*\d)\s*(?:руб|₽|р\b|RUB|рублей)', text, re.IGNORECASE)
    if currency_matches:
        amounts = []
        for raw in currency_matches:
            try:
                val = float(raw.replace(" ", "").replace(",", "."))
                if 0.50 < val < 10_000_000:
                    amounts.append(val)
            except ValueError:
                pass
        if amounts:
            return max(amounts)  # Самая большая сумма — скорее всего итого

    # Шаг 4: Fallback — самое большое число, похожее на сумму (NN.NN)
    money_pattern = re.findall(r'\b(\d{1,7}[.,]\d{2})\b', text)
    candidates = []
    for raw in money_pattern:
        try:
            val = float(raw.replace(",", "."))
            if 1 < val < 10_000_000:
                candidates.append(val)
        except ValueError:
            pass
    if candidates:
        return max(candidates)

    return None


def _extract_date(text: str) -> Optional[str]:
    """Извлекает дату из чека."""
    patterns = [
        # DD.MM.YYYY или DD/MM/YYYY
        (r'(\d{2})[./](\d{2})[./](\d{4})', lambda g: f"{g[2]}-{g[1]}-{g[0]}"),
        # YYYY-MM-DD
        (r'(\d{4})-(\d{2})-(\d{2})', lambda g: f"{g[0]}-{g[1]}-{g[2]}"),
        # DD.MM.YY
        (r'(\d{2})[./](\d{2})[./](\d{2})\b', lambda g: f"20{g[2]}-{g[1]}-{g[0]}"),
    ]
    for pattern, formatter in patterns:
        m = re.search(pattern, text)
        if m:
            try:
                date_str = formatter(m.groups())
                # Валидация
                dt = datetime.strptime(date_str, "%Y-%m-%d")
                # Проверяем разумность: не раньше 2010, не позже 2030
                if 2010 <= dt.year <= 2030:
                    return date_str
            except ValueError:
                pass
    return None


def _extract_merchant(lines: List[str]) -> Optional[str]:
    """Извлекает название магазина (обычно первые строки чека)."""
    candidates = []

    for line in lines[:7]:  # Первые 7 строк
        low = line.lower().strip()

        # Пропускаем строки только из цифр/дат/пунктуации
        if re.match(r'^[\d\s:./,\-=*_+#]+$', line):
            continue

        # Пропускаем известные служебные слова
        words = set(re.findall(r'[а-яё]{3,}', low))
        if words and words.issubset(_SKIP_WORDS):
            continue

        # Пропускаем слишком короткие или слишком длинные строки
        if len(line) < 3 or len(line) > 80:
            continue

        # Пропускаем строки начинающиеся с =, -, *
        if line[0] in '=-*_+#':
            continue

        # Пропускаем ИНН / КПП / ОГРН
        if re.match(r'^(?:инн|кпп|огрн|fn|fd|fp|фн|фд|фп)\s*[:\d]', low):
            continue

        candidates.append(line)

    # Первый кандидат — скорее всего название магазина
    if candidates:
        name = candidates[0].strip()
        # Убираем кавычки по краям
        name = re.sub(r'^[«"\']+|[»"\']+$', '', name).strip()
        if len(name) >= 2:
            return name[:80]

    return None


def _extract_items(lines: List[str]) -> List[str]:
    """Извлекает список товаров из чека."""
    items = []

    # Паттерн: НАЗВАНИЕ (пробелы) ЦЕНА
    # Обычно товары идут как: "Молоко 2.5%   89.90" или "Хлеб белый x2   120.00"
    item_patterns = [
        # Название ... цена (с копейками)
        re.compile(r'^(.{3,50}?)\s{2,}(\d{1,7}[.,]\d{2})\s*$'),
        # Название ... количество x цена
        re.compile(r'^(.{3,50}?)\s{2,}\d+\s*[xXхХ*]\s*\d[\d.,]*\s*=?\s*(\d{1,7}[.,]\d{2})\s*$'),
        # Название ... = цена
        re.compile(r'^(.{3,50}?)\s*=\s*(\d{1,7}[.,]\d{2})\s*$'),
    ]

    for line in lines:
        low = line.lower().strip()

        # Пропускаем строки с итогом и служебные
        if any(kw in low for kw in ['итого', 'итог', 'total', 'всего', 'сумма', 'к оплате',
                                      'ндс', 'налог', 'сдача', 'наличные', 'безнал',
                                      'кассир', 'cashier', 'инн', 'кпп', 'спасибо',
                                      '====', '----', '****']):
            continue

        for pattern in item_patterns:
            m = pattern.match(line)
            if m:
                name = m.group(1).strip()
                # Убираем артикулы в начале (цифры)
                name = re.sub(r'^\d{4,}\s+', '', name).strip()
                # Фильтруем мусор
                if len(name) >= 2 and not name.lower() in _SKIP_WORDS:
                    items.append(name[:100])
                break  # Не проверяем другие паттерны для этой строки

    # Если стандартные паттерны не сработали — ищем строки с ценами
    if not items:
        for line in lines:
            if re.search(r'\d{1,7}[.,]\d{2}', line) and len(line) > 8:
                low = line.lower()
                if any(kw in low for kw in ['итого', 'total', 'всего', 'сумма', 'ндс', 'сдача', 'налог']):
                    continue
                # Убираем число в конце, оставляем название
                cleaned = re.sub(r'\s*\d[\d\s.,]*\s*$', '', line).strip()
                cleaned = re.sub(r'^\d{4,}\s+', '', cleaned).strip()
                if len(cleaned) >= 2 and cleaned.lower() not in _SKIP_WORDS:
                    items.append(cleaned[:100])

    # Убираем дубликаты сохраняя порядок
    seen = set()
    unique_items = []
    for item in items:
        key = item.lower()
        if key not in seen:
            seen.add(key)
            unique_items.append(item)

    return unique_items[:25]
