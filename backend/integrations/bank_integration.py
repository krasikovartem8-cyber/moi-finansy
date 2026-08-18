"""
Модуль для интеграции с банковскими API
Поддерживает: Tinkoff, Сбербанк (базовая реализация)
"""
import os
import httpx
import base64
from typing import Optional, Dict, Any
import logging

logger = logging.getLogger(__name__)

class TinkoffAPI:
    """Интеграция с Tinkoff OpenAPI"""
    
    BASE_URL = "https://business.tinkoff.ru/openapi/api/v1"
    AUTH_URL = "https://www.tinkoff.ru/business/openapi/oauth/authorize"
    TOKEN_URL = "https://www.tinkoff.ru/business/openapi/oauth/token"
    
    def __init__(self):
        self.client_id = os.environ.get('TINKOFF_CLIENT_ID') or os.environ.get('ТИНЬКОФФ_CLIENT_ID')
        self.client_secret = os.environ.get('TINKOFF_CLIENT_SECRET') or os.environ.get('ТИНЬКОФФ_CLIENT_SECRET')
        self.redirect_uri = os.environ.get('TINKOFF_REDIRECT_URI') or os.environ.get('ТИНЬКОФФ_REDIRECT_URI', 'http://localhost:3000/dashboard/banks/callback')
    
    def get_authorization_url(self, state: str) -> str:
        """Генерирует URL для OAuth авторизации"""
        params = {
            'response_type': 'code',
            'client_id': self.client_id,
            'redirect_uri': self.redirect_uri,
            'scope': 'accounts statements',
            'state': state
        }
        query_string = '&'.join([f"{k}={v}" for k, v in params.items()])
        return f"{self.AUTH_URL}?{query_string}"
    
    async def exchange_code_for_token(self, code: str) -> Optional[Dict[str, Any]]:
        """Обменивает код авторизации на токен доступа"""
        if not self.client_id or not self.client_secret:
            logger.error("Tinkoff API credentials not configured")
            return None
        
        try:
            # Basic Auth для Tinkoff
            credentials = base64.b64encode(
                f"{self.client_id}:{self.client_secret}".encode()
            ).decode()
            
            async with httpx.AsyncClient() as client:
                response = await client.post(
                    self.TOKEN_URL,
                    headers={
                        'Authorization': f'Basic {credentials}',
                        'Content-Type': 'application/x-www-form-urlencoded'
                    },
                    data={
                        'grant_type': 'authorization_code',
                        'code': code,
                        'redirect_uri': self.redirect_uri
                    }
                )
                
                if response.status_code == 200:
                    return response.json()
                else:
                    logger.error(f"Tinkoff token exchange failed: {response.text}")
                    return None
                    
        except Exception as e:
            logger.error(f"Error exchanging Tinkoff code: {e}")
            return None
    
    async def refresh_token(self, refresh_token: str) -> Optional[Dict[str, Any]]:
        """Обновляет токен доступа"""
        if not self.client_id or not self.client_secret:
            return None
        
        try:
            credentials = base64.b64encode(
                f"{self.client_id}:{self.client_secret}".encode()
            ).decode()
            
            async with httpx.AsyncClient() as client:
                response = await client.post(
                    self.TOKEN_URL,
                    headers={
                        'Authorization': f'Basic {credentials}',
                        'Content-Type': 'application/x-www-form-urlencoded'
                    },
                    data={
                        'grant_type': 'refresh_token',
                        'refresh_token': refresh_token
                    }
                )
                
                if response.status_code == 200:
                    return response.json()
                else:
                    logger.error(f"Tinkoff token refresh failed: {response.text}")
                    return None
                    
        except Exception as e:
            logger.error(f"Error refreshing Tinkoff token: {e}")
            return None
    
    async def get_accounts(self, access_token: str) -> Optional[list]:
        """Получает список счетов"""
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    f"{self.BASE_URL}/accounts",
                    headers={
                        'Authorization': f'Bearer {access_token}',
                        'Content-Type': 'application/json'
                    }
                )
                
                if response.status_code == 200:
                    data = response.json()
                    return data.get('payload', {}).get('accounts', [])
                else:
                    logger.error(f"Tinkoff get accounts failed: {response.text}")
                    return None
                    
        except Exception as e:
            logger.error(f"Error getting Tinkoff accounts: {e}")
            return None
    
    async def get_balance(self, access_token: str, account_id: str) -> Optional[float]:
        """Получает баланс счета"""
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    f"{self.BASE_URL}/accounts/{account_id}/balance",
                    headers={
                        'Authorization': f'Bearer {access_token}',
                        'Content-Type': 'application/json'
                    }
                )
                
                if response.status_code == 200:
                    data = response.json()
                    return float(data.get('payload', {}).get('balance', 0))
                else:
                    logger.error(f"Tinkoff get balance failed: {response.text}")
                    return None
                    
        except Exception as e:
            logger.error(f"Error getting Tinkoff balance: {e}")
            return None
    
    async def get_transactions(self, access_token: str, account_id: str, 
                              from_date: str, to_date: str) -> Optional[list]:
        """Получает транзакции за период"""
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    f"{self.BASE_URL}/accounts/{account_id}/statements",
                    headers={
                        'Authorization': f'Bearer {access_token}',
                        'Content-Type': 'application/json'
                    },
                    params={
                        'from': from_date,
                        'to': to_date
                    }
                )
                
                if response.status_code == 200:
                    data = response.json()
                    return data.get('payload', {}).get('operations', [])
                else:
                    logger.error(f"Tinkoff get transactions failed: {response.text}")
                    return None
                    
        except Exception as e:
            logger.error(f"Error getting Tinkoff transactions: {e}")
            return None


class SberbankAPI:
    """Интеграция с Сбербанк API (базовая структура)"""
    
    BASE_URL = "https://api.sberbank.ru/ru/prod"
    AUTH_URL = "https://api.sberbank.ru/ru/prod/oauth/authorize"
    TOKEN_URL = "https://api.sberbank.ru/ru/prod/oauth/token"
    
    def __init__(self):
        self.client_id = os.environ.get('SBERBANK_CLIENT_ID') or os.environ.get('СБЕРБАНК_CLIENT_ID')
        self.client_secret = os.environ.get('SBERBANK_CLIENT_SECRET') or os.environ.get('СБЕРБАНК_CLIENT_SECRET')
        self.redirect_uri = os.environ.get('SBERBANK_REDIRECT_URI') or os.environ.get('СБЕРБАНК_REDIRECT_URI', 'http://localhost:3000/dashboard/banks/callback')
    
    def get_authorization_url(self, state: str) -> str:
        """Генерирует URL для OAuth авторизации"""
        params = {
            'response_type': 'code',
            'client_id': self.client_id,
            'redirect_uri': self.redirect_uri,
            'scope': 'accounts statements',
            'state': state
        }
        query_string = '&'.join([f"{k}={v}" for k, v in params.items()])
        return f"{self.AUTH_URL}?{query_string}"
    
    async def exchange_code_for_token(self, code: str) -> Optional[Dict[str, Any]]:
        """Обменивает код авторизации на токен доступа"""
        # Реализация аналогична Tinkoff
        # Требуется документация Сбербанк API
        logger.warning("Sberbank API integration not fully implemented")
        return None


def get_bank_api(bank_name: str):
    """Возвращает API клиент для указанного банка"""
    if bank_name.lower() in ['тинькофф', 'tinkoff']:
        return TinkoffAPI()
    elif bank_name.lower() in ['сбербанк', 'sberbank', 'сбер']:
        return SberbankAPI()
    else:
        return None
