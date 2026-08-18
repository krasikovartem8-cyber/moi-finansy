import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Mail, Lock, User, ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../lib/api';
import { translations } from '../lib/translations';
import { toast } from 'sonner';

const Auth = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { login: authLogin, language } = useAuth();
  const isLoginPage = location.pathname === '/login';
  const t = translations[language];

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    name: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const validateForm = () => {
    const newErrors = {};
    
    if (!formData.email) {
      newErrors.email = language === 'ru' ? 'Введите email' : 'Enter email';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = language === 'ru' ? 'Некорректный email' : 'Invalid email';
    }
    
    if (!formData.password) {
      newErrors.password = language === 'ru' ? 'Введите пароль' : 'Enter password';
    } else if (formData.password.length < 6) {
      newErrors.password = language === 'ru' ? 'Минимум 6 символов' : 'Minimum 6 characters';
    }
    
    if (!isLoginPage) {
      if (!formData.name) {
        newErrors.name = language === 'ru' ? 'Введите имя' : 'Enter name';
      }
      if (formData.password !== formData.confirmPassword) {
        newErrors.confirmPassword = language === 'ru' ? 'Пароли не совпадают' : 'Passwords do not match';
      }
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    
    setLoading(true);
    try {
      const response = isLoginPage
        ? await authAPI.login({ email: formData.email, password: formData.password })
        : await authAPI.register({ 
            email: formData.email, 
            password: formData.password, 
            name: formData.name,
            language 
          });
      
      authLogin(response.data.token, response.data.user);
      toast.success(isLoginPage 
        ? (language === 'ru' ? 'Вход выполнен!' : 'Logged in!') 
        : (language === 'ru' ? 'Аккаунт создан!' : 'Account created!'));
      navigate('/dashboard');
    } catch (error) {
      const message = error.response?.data?.detail || 
        (language === 'ru' ? 'Произошла ошибка' : 'An error occurred');
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  return (
    <div className="min-h-screen bg-[#030712] flex items-center justify-center p-6 relative overflow-hidden">
      {/* Background effects */}
      <div className="absolute inset-0">
        <div className="absolute top-1/3 left-1/4 w-96 h-96 bg-indigo-500/20 rounded-full blur-[128px]" />
        <div className="absolute bottom-1/3 right-1/4 w-96 h-96 bg-purple-500/20 rounded-full blur-[128px]" />
      </div>

      <div className="w-full max-w-md relative">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          {/* Back link */}
          <Link 
            to="/" 
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-white transition-colors mb-8"
            data-testid="back-to-home"
          >
            <ArrowLeft className="w-4 h-4" />
            {language === 'ru' ? 'На главную' : 'Back to home'}
          </Link>

          <Card className="glass-card border-white/10">
            <CardHeader className="text-center pb-2">
              {/* Logo */}
              <div className="app-logo-box w-16 h-16 rounded-2xl mx-auto mb-4" style={{ width: '4rem', height: '4rem' }}>
                <span className="text-3xl font-bold">₽</span>
              </div>
              <CardTitle className="font-heading text-2xl">
                {isLoginPage ? t.auth.loginTitle : t.auth.registerTitle}
              </CardTitle>
            </CardHeader>
            
            <CardContent className="pt-6">
              <form onSubmit={handleSubmit} className="space-y-5">
                {!isLoginPage && (
                  <div className="space-y-2">
                    <Label htmlFor="name" className="text-sm font-medium">{t.auth.name}</Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                      <Input
                        id="name"
                        name="name"
                        type="text"
                        value={formData.name}
                        onChange={handleChange}
                        className="pl-10 bg-white/5 border-white/10 focus:border-indigo-500/50"
                        placeholder={language === 'ru' ? 'Ваше имя' : 'Your name'}
                        data-testid="register-name-input"
                      />
                    </div>
                    {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="email" className="text-sm font-medium">{t.auth.email}</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleChange}
                      className="pl-10 bg-white/5 border-white/10 focus:border-indigo-500/50"
                      placeholder="email@example.com"
                      data-testid="auth-email-input"
                    />
                  </div>
                  {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm font-medium">{t.auth.password}</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={handleChange}
                      className="pl-10 pr-10 bg-white/5 border-white/10 focus:border-indigo-500/50"
                      placeholder="••••••••"
                      data-testid="auth-password-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
                </div>

                {!isLoginPage && (
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword" className="text-sm font-medium">{t.auth.confirmPassword}</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                      <Input
                        id="confirmPassword"
                        name="confirmPassword"
                        type={showPassword ? 'text' : 'password'}
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        className="pl-10 bg-white/5 border-white/10 focus:border-indigo-500/50"
                        placeholder="••••••••"
                        data-testid="register-confirm-password-input"
                      />
                    </div>
                    {errors.confirmPassword && <p className="text-xs text-destructive">{errors.confirmPassword}</p>}
                  </div>
                )}

                <Button 
                  type="submit" 
                  className="w-full btn-primary-gradient rounded-full py-6"
                  disabled={loading}
                  data-testid="auth-submit-btn"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    isLoginPage ? t.auth.login : t.auth.register
                  )}
                </Button>
              </form>

              <div className="mt-6 text-center text-sm">
                <span className="text-muted-foreground">
                  {isLoginPage ? t.auth.noAccount : t.auth.hasAccount}
                </span>{' '}
                <Link 
                  to={isLoginPage ? '/register' : '/login'} 
                  className="text-indigo-400 hover:text-indigo-300 font-medium transition-colors"
                  data-testid="auth-toggle-link"
                >
                  {isLoginPage ? t.auth.register : t.auth.login}
                </Link>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
};

export default Auth;
