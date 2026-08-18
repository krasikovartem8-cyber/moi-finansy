import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, User, Globe, Bell, Shield, Crown, Check, Loader2
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Switch } from '../components/ui/switch';
import { useAuth } from '../context/AuthContext';
import { userAPI, notificationsAPI } from '../lib/api';
import { translations } from '../lib/translations';
import { isSoundEnabled, setSoundEnabled } from '../lib/sounds';
import { toast } from 'sonner';

const Settings = () => {
  const { user, language, changeLanguage, updateUser, isPremium } = useAuth();
  const navigate = useNavigate();
  const t = translations[language];
  
  const [name, setName] = useState(user?.name || '');
  const [saving, setSaving] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [notifications, setNotifications] = useState({
    email: true,
    push: true,
    weekly: false,
  });
  const [soundsOn, setSoundsOn] = useState(() => isSoundEnabled());
  const [pushSubscribing, setPushSubscribing] = useState(false);

  const subscribeToPush = async () => {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      toast.error(language === 'ru' ? 'Push не поддерживается в этом браузере' : 'Push not supported');
      return false;
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      toast.error(language === 'ru' ? 'Разрешите уведомления в настройках браузера' : 'Allow notifications in browser settings');
      return false;
    }
    const reg = await navigator.serviceWorker.register(`${process.env.PUBLIC_URL || ''}/sw-push.js`, { scope: '/' });
    await reg.update();
    const res = await notificationsAPI.getVapidPublic();
    const vapidPublicKey = res?.data?.vapid_public_key;
    if (!vapidPublicKey) {
      toast.error(language === 'ru' ? 'Сервер не настроен для push. Обратитесь к администратору.' : 'Server not configured for push.');
      return false;
    }
    const applicationServerKey = Uint8Array.from(atob(vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
    const payload = subscription.toJSON();
    try {
      await notificationsAPI.pushSubscribe({
        endpoint: payload.endpoint,
        keys: payload.keys || { p256dh: '', auth: '' },
      });
    } catch (err) {
      if (err.response?.status === 503) {
        toast.error(language === 'ru' ? 'Push не настроен. Примените миграцию add_push_subscriptions.sql' : 'Push not configured. Apply migration add_push_subscriptions.sql');
      } else {
        toast.error(err.response?.data?.detail || (language === 'ru' ? 'Ошибка подписки' : 'Subscribe error'));
      }
      return false;
    }
    toast.success(language === 'ru' ? 'Уведомления на устройство включены' : 'Device notifications enabled');
    return true;
  };

  const handleSaveProfile = async () => {
    if (!name.trim()) {
      toast.error(language === 'ru' ? 'Введите имя' : 'Enter name');
      return;
    }
    
    setSaving(true);
    try {
      const response = await userAPI.updateProfile({ name, language });
      updateUser({ ...user, name, language });
      toast.success(language === 'ru' ? 'Профиль обновлён' : 'Profile updated');
    } catch (error) {
      toast.error(language === 'ru' ? 'Ошибка сохранения' : 'Error saving');
    } finally {
      setSaving(false);
    }
  };

  const handleUpgradeToPremium = async () => {
    setUpgrading(true);
    try {
      await userAPI.upgradeToPremium();
      updateUser({ ...user, role: 'premium' });
      toast.success(language === 'ru' ? 'Вы теперь Premium! 🎉' : 'You are now Premium! 🎉');
    } catch (error) {
      toast.error(language === 'ru' ? 'Ошибка' : 'Error');
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#030712] text-white">
      {/* Header */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#030712]/80 border-b border-white/5 px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center gap-4">
          <Link to="/dashboard">
            <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <h1 className="font-heading text-2xl font-bold">{t.settings.title}</h1>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Profile Section */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="glass-card border-white/5">
            <CardHeader>
              <CardTitle className="font-heading flex items-center gap-2">
                <User className="w-5 h-5 text-indigo-400" />
                {t.settings.profile}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-3xl font-bold">
                  {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div>
                  <p className="font-semibold text-lg">{user?.name}</p>
                  <p className="text-sm text-muted-foreground">{user?.email}</p>
                  <div className="flex items-center gap-2 mt-1">
                    {isPremium ? (
                      <span className="flex items-center gap-1 text-xs bg-gradient-to-r from-yellow-500 to-orange-500 text-black px-2 py-0.5 rounded-full font-semibold">
                        <Crown className="w-3 h-3" />
                        Premium
                      </span>
                    ) : (
                      <span className="text-xs bg-white/10 px-2 py-0.5 rounded-full">
                        {language === 'ru' ? 'Бесплатный' : 'Free'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="name">{t.auth.name}</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="bg-white/5 border-white/10"
                  data-testid="settings-name-input"
                />
              </div>

              <Button 
                onClick={handleSaveProfile}
                disabled={saving}
                className="btn-primary-gradient rounded-full"
                data-testid="save-profile-btn"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                {t.settings.save}
              </Button>
            </CardContent>
          </Card>
        </motion.div>

        {/* Language Section */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="glass-card border-white/5">
            <CardHeader>
              <CardTitle className="font-heading flex items-center gap-2">
                <Globe className="w-5 h-5 text-indigo-400" />
                {t.settings.language}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => changeLanguage('ru')}
                  className={`p-4 rounded-xl border transition-all flex items-center justify-center gap-3 ${
                    language === 'ru'
                      ? 'bg-indigo-500/20 border-indigo-500/50'
                      : 'border-white/10 hover:border-white/30'
                  }`}
                  data-testid="lang-ru-btn"
                >
                  <span className="text-2xl">🇷🇺</span>
                  <span className={language === 'ru' ? 'font-semibold' : 'text-muted-foreground'}>
                    Русский
                  </span>
                  {language === 'ru' && <Check className="w-5 h-5 text-indigo-400" />}
                </button>
                <button
                  onClick={() => changeLanguage('en')}
                  className={`p-4 rounded-xl border transition-all flex items-center justify-center gap-3 ${
                    language === 'en'
                      ? 'bg-indigo-500/20 border-indigo-500/50'
                      : 'border-white/10 hover:border-white/30'
                  }`}
                  data-testid="lang-en-btn"
                >
                  <span className="text-2xl">🇺🇸</span>
                  <span className={language === 'en' ? 'font-semibold' : 'text-muted-foreground'}>
                    English
                  </span>
                  {language === 'en' && <Check className="w-5 h-5 text-indigo-400" />}
                </button>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Sound effects */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <Card className="glass-card border-white/5">
            <CardHeader>
              <CardTitle className="font-heading flex items-center gap-2">
                <span className="text-xl" aria-hidden>🔊</span>
                {language === 'ru' ? 'Звуковые эффекты' : 'Sound effects'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">
                    {language === 'ru' ? 'Звуки при действиях' : 'Sounds on actions'}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {language === 'ru' ? 'При добавлении цели, достижении цели и т.д.' : 'When adding a goal, reaching a goal, etc.'}
                  </p>
                </div>
                <Switch
                  checked={soundsOn}
                  onCheckedChange={(checked) => {
                    setSoundsOn(checked);
                    setSoundEnabled(checked);
                  }}
                  data-testid="sound-effects-switch"
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Notifications Section */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card className="glass-card border-white/5">
            <CardHeader>
              <CardTitle className="font-heading flex items-center gap-2">
                <Bell className="w-5 h-5 text-indigo-400" />
                {t.settings.notifications}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">
                    {language === 'ru' ? 'Email уведомления' : 'Email notifications'}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {language === 'ru' ? 'Важные обновления на почту' : 'Important updates via email'}
                  </p>
                </div>
                <Switch
                  checked={notifications.email}
                  onCheckedChange={(checked) => setNotifications(prev => ({ ...prev, email: checked }))}
                  data-testid="email-notifications-switch"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">
                    {language === 'ru' ? 'Push уведомления' : 'Push notifications'}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {language === 'ru' ? 'На телефон или браузер при пополнении, списании, достижении цели' : 'To phone or browser on income, expense, goal completed'}
                  </p>
                </div>
                <Switch
                  checked={notifications.push}
                  disabled={pushSubscribing}
                  onCheckedChange={async (checked) => {
                    if (checked) {
                      setPushSubscribing(true);
                      const ok = await subscribeToPush();
                      setNotifications(prev => ({ ...prev, push: ok }));
                      setPushSubscribing(false);
                    } else {
                      setNotifications(prev => ({ ...prev, push: false }));
                    }
                  }}
                  data-testid="push-notifications-switch"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">
                    {language === 'ru' ? 'Еженедельный отчёт' : 'Weekly report'}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {language === 'ru' ? 'Сводка за неделю' : 'Weekly summary'}
                  </p>
                </div>
                <Switch
                  checked={notifications.weekly}
                  onCheckedChange={(checked) => setNotifications(prev => ({ ...prev, weekly: checked }))}
                  data-testid="weekly-report-switch"
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Premium Section */}
        {!isPremium && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
            <Card className="glass-card border-indigo-500/30 overflow-hidden relative">
              <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-indigo-500/20 to-purple-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
              <CardHeader>
                <CardTitle className="font-heading flex items-center gap-2">
                  <Crown className="w-5 h-5 text-yellow-400" />
                  {language === 'ru' ? 'Перейти на Premium' : 'Upgrade to Premium'}
                </CardTitle>
              </CardHeader>
              <CardContent className="relative">
                <ul className="space-y-2 mb-6">
                  {translations[language].pricing.premium.features.map((feature, index) => (
                    <li key={index} className="flex items-center gap-2 text-sm">
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Button 
                  onClick={handleUpgradeToPremium}
                  disabled={upgrading}
                  className="w-full btn-primary-gradient rounded-full"
                  data-testid="upgrade-premium-btn"
                >
                  {upgrading ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <Crown className="w-4 h-4 mr-2" />
                  )}
                  {language === 'ru' ? 'Активировать Premium (демо)' : 'Activate Premium (demo)'}
                </Button>
                <p className="text-xs text-muted-foreground text-center mt-2">
                  {language === 'ru' 
                    ? 'В демо-режиме Premium активируется бесплатно'
                    : 'In demo mode, Premium is activated for free'}
                </p>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Security Section */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
          <Card className="glass-card border-white/5">
            <CardHeader>
              <CardTitle className="font-heading flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-400" />
                {t.settings.security}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button variant="outline" className="w-full border-white/10" data-testid="change-password-btn">
                {language === 'ru' ? 'Изменить пароль' : 'Change Password'}
              </Button>
              <Button variant="outline" className="w-full border-rose-500/30 text-rose-400 hover:bg-rose-500/10" data-testid="delete-account-btn">
                {language === 'ru' ? 'Удалить аккаунт' : 'Delete Account'}
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </main>
    </div>
  );
};

export default Settings;
