"""
EasyOCR — бесплатное распознавание текста на изображениях.

Установка: pip install easyocr
Никаких API ключей, регистрации, внешних сервисов.
Работает локально, поддерживает русский и английский.

При первом запуске скачает модели (~100 МБ) — потом работает офлайн.
"""

import logging
import base64
import io
from typing import Dict, Any, Optional

logger = logging.getLogger(__name__)

# ══════════════════════════════════════════════════════════════
#  Инициализация EasyOCR (ленивая загрузка — один раз)
# ══════════════════════════════════════════════════════════════

_reader = None
_available = None


def _get_reader():
    """Получить (или создать) экземпляр EasyOCR Reader."""
    global _reader
    if _reader is None:
        try:
            import easyocr
            logger.info("Initializing EasyOCR (first time may download models)...")
            _reader = easyocr.Reader(
                ['ru', 'en'],
                gpu=False,  # CPU — надёжнее и не требует CUDA
                verbose=False
            )
            logger.info("EasyOCR initialized successfully (ru + en)")
        except Exception as e:
            logger.warning("EasyOCR initialization failed: %s", e)
            _reader = None
    return _reader


def is_available() -> bool:
    """Проверить, доступен ли EasyOCR."""
    global _available
    if _available is not None:
        return _available
    try:
        import easyocr
        _available = True
    except ImportError:
        _available = False
        logger.info("EasyOCR not installed: pip install easyocr")
    return _available


# ══════════════════════════════════════════════════════════════
#  Основная функция: распознавание чека
# ══════════════════════════════════════════════════════════════

def ocr_receipt_base64(image_base64: str) -> Dict[str, Any]:
    """
    Распознать чек из base64 изображения через EasyOCR.
    Возвращает: amount, date, merchant, items, raw_text.
    """
    if not is_available():
        return {"error": "easyocr_not_installed", "message": "EasyOCR не установлен: pip install easyocr"}

    reader = _get_reader()
    if reader is None:
        return {"error": "easyocr_init_failed", "message": "Не удалось инициализировать EasyOCR"}

    try:
        # Декодируем base64 в байты
        raw_bytes = base64.b64decode(image_base64)

        # EasyOCR может читать из байтов напрямую
        results = reader.readtext(raw_bytes, detail=1, paragraph=False)

        if not results:
            return {"error": "no_text", "message": "Текст на чеке не распознан. Попробуйте более чёткое фото."}

        # Собираем текст построчно (сортируем по Y-координаате — сверху вниз)
        # results: [(bbox, text, confidence), ...]
        sorted_results = sorted(results, key=lambda r: r[0][0][1])  # Sort by top-Y

        lines = []
        full_text_parts = []

        for bbox, text, conf in sorted_results:
            text = text.strip()
            if text and conf > 0.15:  # Фильтруем мусор с очень низкой уверенностью
                full_text_parts.append(text)

        # Группируем текст в строки (близкие по Y-координате)
        if sorted_results:
            lines = _group_into_lines(sorted_results)

        raw_text = '\n'.join(lines) if lines else '\n'.join(full_text_parts)

        if len(raw_text.strip()) < 5:
            return {"error": "no_text", "message": "Текст на чеке не распознан."}

        logger.info("EasyOCR recognized %d chars, %d lines", len(raw_text), len(lines))

        # Парсим текст через уже готовый парсер из local_ocr
        from integrations.local_ocr import _parse_receipt_text
        parsed_data = _parse_receipt_text(raw_text)
        parsed_data["ocr_method"] = "easyocr"

        return parsed_data

    except Exception as e:
        logger.warning("EasyOCR error: %s", e, exc_info=True)
        return {"error": str(e)[:200], "message": "Ошибка при распознавании чека через EasyOCR."}


def _group_into_lines(results, y_threshold=15):
    """
    Группирует распознанные слова в строки по Y-координатам.
    Слова с близкими Y считаются одной строкой.
    """
    if not results:
        return []

    # Каждый результат: (bbox, text, conf)
    # bbox: [[x1,y1], [x2,y2], [x3,y3], [x4,y4]]
    items = []
    for bbox, text, conf in results:
        if conf < 0.15 or not text.strip():
            continue
        top_y = (bbox[0][1] + bbox[3][1]) / 2  # Средний Y верхнего и нижнего
        left_x = bbox[0][0]
        items.append((top_y, left_x, text.strip()))

    if not items:
        return []

    # Сортируем по Y, потом по X
    items.sort(key=lambda x: (x[0], x[1]))

    # Группируем
    lines = []
    current_line = [items[0]]
    current_y = items[0][0]

    for i in range(1, len(items)):
        y, x, text = items[i]
        if abs(y - current_y) <= y_threshold:
            current_line.append(items[i])
        else:
            # Завершаем текущую строку
            current_line.sort(key=lambda x: x[1])  # Сортируем по X (слева направо)
            line_text = ' '.join(t for _, _, t in current_line)
            lines.append(line_text)
            current_line = [items[i]]
            current_y = y

    # Последняя строка
    if current_line:
        current_line.sort(key=lambda x: x[1])
        line_text = ' '.join(t for _, _, t in current_line)
        lines.append(line_text)

    return lines
