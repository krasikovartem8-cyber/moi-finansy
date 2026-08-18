"""
OCR.space — бесплатный облачный OCR-сервис для распознавания чеков.

Бесплатный тариф: 25 000 запросов/месяц, без кредитной карты.
Получить API-ключ: https://ocr.space/OCRAPI (бесплатно)

Особенности:
  - isTable=true — режим распознавания чеков/таблиц (сохраняет структуру)
  - OCREngine 2 — более точный движок
  - Поддержка русского языка (language=rus)
"""

import os
import logging
import httpx
import base64
from typing import Dict, Any, Optional

logger = logging.getLogger(__name__)

# ══════════════════════════════════════════════════════════════
#  Конфигурация
# ══════════════════════════════════════════════════════════════

OCR_SPACE_API_URL = "https://api.ocr.space/parse/image"


def get_api_key() -> Optional[str]:
    """Получить API-ключ OCR.space из переменных окружения."""
    key = os.environ.get("OCR_SPACE_API_KEY", "").strip()
    return key if key and key != "your_ocr_space_api_key" else None


def is_available() -> bool:
    """Проверить, доступен ли OCR.space (есть API-ключ)."""
    return get_api_key() is not None


# ══════════════════════════════════════════════════════════════
#  Основная функция: распознавание чека
# ══════════════════════════════════════════════════════════════

async def ocr_receipt_base64(image_base64: str) -> Dict[str, Any]:
    """
    Отправить изображение чека (base64) в OCR.space и вернуть
    распознанные данные: amount, date, merchant, items.
    """
    api_key = get_api_key()
    if not api_key:
        return {"error": "no_api_key", "message": "OCR.space API key not configured"}

    try:
        # Определяем формат изображения
        # Пробуем определить по первым байтам base64
        prefix = "data:image/png;base64,"
        try:
            raw = base64.b64decode(image_base64[:20] + "==")
            if raw[:2] == b'\xff\xd8':
                prefix = "data:image/jpeg;base64,"
            elif raw[:4] == b'\x89PNG':
                prefix = "data:image/png;base64,"
        except Exception:
            pass

        payload = {
            "apikey": api_key,
            "base64Image": prefix + image_base64,
            "language": "rus",
            "isTable": True,          # Режим чеков/таблиц
            "OCREngine": 2,           # Более точный движок
            "scale": True,            # Увеличение для лучшего качества
            "isCreateSearchablePdf": False,
            "isSearchablePdfHideTextLayer": False,
        }

        logger.info("Sending receipt to OCR.space (Engine 2, Russian)...")

        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(OCR_SPACE_API_URL, data=payload)
            response.raise_for_status()
            result = response.json()

        # Проверяем ответ
        if result.get("IsErroredOnProcessing"):
            error_msg = ""
            if result.get("ParsedResults"):
                error_msg = result["ParsedResults"][0].get("ErrorMessage", "")
            elif result.get("ErrorMessage"):
                error_msg = str(result["ErrorMessage"])
            logger.warning("OCR.space error: %s", error_msg)
            return {"error": "ocr_space_error", "message": f"OCR.space: {error_msg[:200]}"}

        exit_code = result.get("OCRExitCode", 0)
        if exit_code != 1:
            # 1 = success, 2 = partially parsed, 3/4 = error
            if exit_code in (3, 4):
                error_msg = ""
                if result.get("ParsedResults"):
                    error_msg = result["ParsedResults"][0].get("ErrorMessage", "")
                return {"error": "ocr_failed", "message": f"OCR.space не смог распознать: {error_msg[:200]}"}

        # Извлекаем текст
        parsed_results = result.get("ParsedResults", [])
        if not parsed_results:
            return {"error": "no_results", "message": "OCR.space не вернул результатов."}

        raw_text = parsed_results[0].get("ParsedText", "").strip()
        if not raw_text or len(raw_text) < 5:
            return {"error": "empty_text", "message": "Текст на чеке не распознан. Попробуйте более чёткое фото."}

        logger.info("OCR.space returned %d chars of text", len(raw_text))

        # Парсим текст через уже готовый парсер из local_ocr
        from integrations.local_ocr import _parse_receipt_text
        parsed_data = _parse_receipt_text(raw_text)

        # Если парсер не нашёл сумму — пробуем Engine 1 (другой алгоритм)
        if not parsed_data.get("amount") or "error" in parsed_data:
            logger.info("Engine 2 didn't find amount, trying Engine 1...")
            fallback = await _try_engine1(api_key, prefix + image_base64)
            if fallback and fallback.get("amount") and "error" not in fallback:
                parsed_data = fallback

        parsed_data["ocr_method"] = "ocr_space"
        return parsed_data

    except httpx.TimeoutException:
        logger.warning("OCR.space timeout after 30s")
        return {"error": "timeout", "message": "OCR.space не ответил за 30 секунд."}
    except httpx.HTTPStatusError as e:
        logger.warning("OCR.space HTTP error: %s", e.response.status_code)
        return {"error": "http_error", "message": f"OCR.space вернул ошибку {e.response.status_code}"}
    except Exception as e:
        logger.warning("OCR.space unexpected error: %s", e, exc_info=True)
        return {"error": str(e)[:200], "message": "Ошибка при обращении к OCR.space"}


async def _try_engine1(api_key: str, base64_with_prefix: str) -> Optional[Dict[str, Any]]:
    """Попробовать OCR Engine 1 как fallback (другой алгоритм)."""
    try:
        payload = {
            "apikey": api_key,
            "base64Image": base64_with_prefix,
            "language": "rus",
            "isTable": True,
            "OCREngine": 1,
            "scale": True,
        }

        async with httpx.AsyncClient(timeout=25.0) as client:
            response = await client.post(OCR_SPACE_API_URL, data=payload)
            response.raise_for_status()
            result = response.json()

        if result.get("OCRExitCode") == 1 and result.get("ParsedResults"):
            raw_text = result["ParsedResults"][0].get("ParsedText", "").strip()
            if raw_text and len(raw_text) >= 5:
                from integrations.local_ocr import _parse_receipt_text
                parsed = _parse_receipt_text(raw_text)
                if parsed.get("amount"):
                    parsed["ocr_engine"] = 1
                    return parsed

    except Exception as e:
        logger.warning("OCR.space Engine 1 fallback error: %s", e)

    return None
