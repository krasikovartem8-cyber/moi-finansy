# 🚀 Инструкция по запуску проекта "Мои финансы"

## ✅ Проверка перед запуском

### 1. Убедитесь, что установлено:
- ✅ **Python 3.11+** (проверьте: `python --version`)
- ✅ **Node.js и npm** (проверьте: `node --version` и `npm --version`)
- ✅ **PostgreSQL** установлен и запущен
- ✅ **База данных `myfinances` создана** (если нет - см. раздел "Создание БД")

### 2. Проверьте конфигурацию:

**Backend** (`backend/.env`):
```env
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=postgres
POSTGRES_PASSWORD=123456
POSTGRES_DB=myfinances
CORS_ORIGINS=http://localhost:3000
JWT_SECRET_KEY=ваш_секретный_ключ
FRONTEND_URL=http://localhost:3000
```

**Frontend** (`frontend/.env`):
```env
REACT_APP_BACKEND_URL=http://localhost:8000
```

---

## 🚀 Быстрый запуск (РЕКОМЕНДУЕТСЯ)

**Просто запустите скрипт `start-all.ps1` двойным кликом или через PowerShell:**

```powershell
cd "C:\Users\Comp\Desktop\диплом"
.\start-all.ps1
```

Это автоматически запустит Backend и Frontend в отдельных окнах!

**👉 Подробнее: [КАК_ЗАПУСТИТЬ_ВСЕ.md](КАК_ЗАПУСТИТЬ_ВСЕ.md)**

---

## 📋 Пошаговая инструкция (ручной запуск)

### Шаг 1: Создание базы данных (если еще не создана)

**Вариант А: Через pgAdmin**
1. Откройте pgAdmin
2. Подключитесь к серверу PostgreSQL
3. Создайте базу данных `myfinances`
4. Откройте Query Tool
5. Скопируйте содержимое `backend/database_schema.sql` и выполните

**Вариант Б: Через командную строку**
```powershell
# Найдите путь к psql (обычно C:\Program Files\PostgreSQL\15\bin\psql.exe)
& "C:\Program Files\PostgreSQL\15\bin\psql.exe" -U postgres -c "CREATE DATABASE myfinances;"
& "C:\Program Files\PostgreSQL\15\bin\psql.exe" -U postgres -d myfinances -f backend\database_schema.sql
```

---

### Шаг 2: Настройка Backend

1. **Откройте PowerShell** и перейдите в папку проекта:
   ```powershell
   cd "C:\Users\Comp\Desktop\диплом"
   ```

2. **Активируйте виртуальное окружение** (если еще не активировано):
   ```powershell
   .\venv\Scripts\Activate.ps1
   ```
   
   Если видите `(venv)` в начале строки - окружение уже активно.

3. **Перейдите в папку backend**:
   ```powershell
   cd backend
   ```

4. **Установите зависимости**:
   ```powershell
   pip install -r requirements.txt
   ```

5. **Проверьте файл `.env`** в папке `backend/`:
   - Убедитесь, что указан правильный пароль PostgreSQL
   - Убедитесь, что `CORS_ORIGINS=http://localhost:3000`

6. **Запустите сервер**:
   ```powershell
   uvicorn server:app --reload --port 8000
   ```

   ✅ **Сервер запущен!** Оставьте это окно открытым.
   
   Проверьте: откройте http://localhost:8000 в браузере - должно показать JSON с информацией об API.

---

### Шаг 3: Настройка Frontend

1. **Откройте НОВОЕ окно PowerShell** (не закрывайте окно с backend!)

2. **Исправьте политику выполнения** (если npm не работает):
   ```powershell
   Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope Process
   ```

3. **Перейдите в папку frontend**:
   ```powershell
   cd "C:\Users\Comp\Desktop\диплом\frontend"
   ```

4. **Установите зависимости**:
   ```powershell
   npm install --legacy-peer-deps
   ```
   
   Используем `--legacy-peer-deps` для решения конфликтов зависимостей.

5. **Запустите frontend**:
   ```powershell
   npm start
   ```

   ✅ **Frontend запущен!** Браузер откроется автоматически на http://localhost:3000

---

## 🎉 Готово!

Теперь у вас запущены:
- ✅ **Backend API**: http://localhost:8000
- ✅ **API Документация**: http://localhost:8000/docs
- ✅ **Frontend**: http://localhost:3000

---

## 📁 Структура проекта

```
диплом/
├── backend/              # Backend (FastAPI + PostgreSQL)
│   ├── .env             # Конфигурация (пароли, ключи)
│   ├── database_schema.sql  # SQL схема базы данных
│   ├── requirements.txt # Python зависимости
│   └── server.py        # Главный файл сервера
│
├── frontend/            # Frontend (React)
│   ├── .env             # Конфигурация (URL backend)
│   ├── package.json     # Node.js зависимости
│   └── src/             # Исходный код React
│
├── README.md            # Основная документация
├── QUICK_START.md       # Быстрый старт
├── INSTALLATION_GUIDE.md # Подробная инструкция по установке
└── START_HERE.md        # Эта инструкция
```

---

## 🔍 Проверка работы

### Backend работает?
- Откройте: http://localhost:8000
- Должно показать: `{"message":"Мои финансы API / My Finances API","version":"1.0.0",...}`

### Frontend работает?
- Откройте: http://localhost:3000
- Должна открыться главная страница приложения

### База данных подключена?
- В логах backend должно быть: `✅ Database connection pool initialized successfully`
- Если ошибка подключения - **см. [БЫСТРОЕ_ИСПРАВЛЕНИЕ_БД.md](БЫСТРОЕ_ИСПРАВЛЕНИЕ_БД.md)**
- Запустите диагностику: `cd backend && python test_db_connection.py`

---

## ⚠️ Решение проблем

### Backend не запускается
- Проверьте, что виртуальное окружение активировано (`(venv)` в начале строки)
- Проверьте, что все зависимости установлены: `pip install -r requirements.txt`
- Проверьте, что PostgreSQL запущен (через "Службы" Windows)

### Frontend не запускается
- Выполните: `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope Process`
- Используйте: `npm install --legacy-peer-deps`
- Проверьте, что Node.js установлен: `node --version`

### Ошибка подключения к БД
- **👉 СМОТРИТЕ: [БЫСТРОЕ_ИСПРАВЛЕНИЕ_БД.md](БЫСТРОЕ_ИСПРАВЛЕНИЕ_БД.md)** - пошаговая инструкция
- Запустите диагностику: `cd backend && python test_db_connection.py`
- Проверьте файл `backend/.env` - правильный ли пароль PostgreSQL
- Убедитесь, что база данных `myfinances` создана
- Убедитесь, что PostgreSQL запущен

---

## 🛑 Остановка серверов

В каждом окне PowerShell нажмите `Ctrl + C` для остановки сервера.

---

## 📝 Примечания

- **Виртуальное окружение** находится в корне проекта: `диплом\venv\`
- **База данных**: используется только PostgreSQL (нет MongoDB или других БД)
- **Все настройки** для localhost уже применены
- **Порт backend**: 8000
- **Порт frontend**: 3000
