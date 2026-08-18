# Как запустить бэкенд

## 1. Перейди в папку backend

```powershell
cd backend
```

(Если виртуальное окружение в корне проекта: `cd путь\к\диплом` потом `cd backend`.)

## 2. Активируй виртуальное окружение

**Если venv в папке backend:**
```powershell
.\venv\Scripts\Activate.ps1
```

**Если venv в корне проекта (диплом):**
```powershell
..\venv\Scripts\Activate.ps1
```

Если PowerShell ругается на выполнение скриптов:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope Process
```

## 3. Установи зависимости (один раз)

```powershell
pip install -r requirements.txt
```

## 4. Настрой .env

В папке `backend` должен быть файл `.env` с параметрами PostgreSQL:

```
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=postgres
POSTGRES_PASSWORD=твой_пароль
POSTGRES_DB=myfinances
JWT_SECRET_KEY=любая_секретная_строка
```

Базу `myfinances` создай в PostgreSQL и примени схему:
```powershell
python database/apply_schema.py
```

## 5. Запусти сервер

```powershell
uvicorn server:app --reload --port 8000
```

Успешный запуск выглядит так:
```
INFO:     Uvicorn running on http://127.0.0.1:8000
INFO:     Application startup complete.
```

Проверка в браузере:
- http://localhost:8000 — ответ API
- http://localhost:8000/docs — документация Swagger

---

**Если бэкенд не поднимается:** проверь, что PostgreSQL запущен, пароль в `.env` верный и база `myfinances` создана. Сервер теперь стартует даже при недоступной БД (в логе будет предупреждение), но запросы к API будут падать до подключения к БД.
