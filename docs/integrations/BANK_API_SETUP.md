# Настройка подключения банков через API

## Поддерживаемые банки

- **Тинькофф** - через Tinkoff OpenAPI
- **Сбербанк** - через Сбербанк API

## Как получить API ключи

### Тинькофф

1. Зарегистрируйтесь на [Tinkoff Business](https://business.tinkoff.ru/)
2. Перейдите в раздел "OpenAPI"
3. Создайте приложение и получите:
   - `CLIENT_ID` (Client ID)
   - `CLIENT_SECRET` (Client Secret)
4. Укажите Redirect URI: `http://localhost:3000/dashboard/banks/callback`

### Сбербанк

1. Зарегистрируйтесь в [Сбербанк API](https://api.sberbank.ru/)
2. Создайте приложение в личном кабинете
3. Получите:
   - `CLIENT_ID` (Client ID)
   - `CLIENT_SECRET` (Client Secret)
4. Укажите Redirect URI: `http://localhost:3000/dashboard/banks/callback`

## Настройка backend/.env

Откройте файл `backend/.env` и добавьте ключи:

```env
# Тинькофф
TINKOFF_CLIENT_ID=ваш_client_id_от_тинькофф
TINKOFF_CLIENT_SECRET=ваш_client_secret_от_тинькофф
TINKOFF_REDIRECT_URI=http://localhost:3000/dashboard/banks/callback

# Сбербанк
SBERBANK_CLIENT_ID=ваш_client_id_от_сбербанка
SBERBANK_CLIENT_SECRET=ваш_client_secret_от_сбербанка
SBERBANK_REDIRECT_URI=http://localhost:3000/dashboard/banks/callback
```

## Как подключить банк

1. Откройте страницу "Банковские счета"
2. Нажмите "Добавить счёт"
3. Выберите банк (Тинькофф или Сбербанк)
4. Нажмите кнопку **"Подключить банк через API"**
5. Откроется окно авторизации банка
6. Войдите в свой банковский аккаунт и разрешите доступ
7. После успешной авторизации счёт будет автоматически добавлен

## Ручное добавление счёта

Если у вас нет API ключей или вы хотите добавить счёт вручную:

1. Выберите банк
2. Введите номер карты/счёта
3. Укажите текущий баланс
4. Нажмите "Добавить вручную"

## Примечания

- Для работы через API нужны реальные ключи от банков
- Без ключей можно добавлять счета только вручную
- После подключения через API баланс будет обновляться автоматически при нажатии "Обновить"
- Для продакшена измените `REDIRECT_URI` на ваш домен
