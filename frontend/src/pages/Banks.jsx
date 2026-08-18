import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Plus, CreditCard, RefreshCw, Trash2, Loader2, Building2
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { useAuth } from '../context/AuthContext';
import { banksAPI } from '../lib/api';
import { translations } from '../lib/translations';
import { toast } from 'sonner';

const Banks = () => {
  const { language } = useAuth();
  const t = translations[language];
  
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [refreshingId, setRefreshingId] = useState(null);
  
  const [formData, setFormData] = useState({
    bank_name: '',
    account_number: '',
    balance: '',
    currency: 'RUB',
    card_type: 'debit',
  });
  const [submitting, setSubmitting] = useState(false);
  const [connectingBank, setConnectingBank] = useState(null);

  const bankOptions = [
    { 
      name: 'Сбербанк', 
      name_en: 'Sberbank', 
      color: '#21A038',
      logo: '🏦',
      canConnect: true
    },
    { 
      name: 'Тинькофф', 
      name_en: 'Tinkoff', 
      color: '#FFDD2D',
      logo: '💳',
      canConnect: true
    },
  ];

  useEffect(() => {
    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    try {
      const response = await banksAPI.getAll();
      setAccounts(Array.isArray(response?.data) ? response.data : []);
    } catch (error) {
      console.error('Error loading accounts:', error);
      setAccounts([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.bank_name || !formData.account_number) {
      toast.error(language === 'ru' ? 'Заполните все поля' : 'Fill in all fields');
      return;
    }
    
    setSubmitting(true);
    try {
      const balance = formData.balance ? parseFloat(formData.balance) : 0;
      if (isNaN(balance)) {
        toast.error(language === 'ru' ? 'Неверный формат баланса' : 'Invalid balance format');
        setSubmitting(false);
        return;
      }
      
      await banksAPI.create({
        bank_name: formData.bank_name,
        account_number: formData.account_number,
        balance: balance,
        currency: formData.currency,
        card_type: formData.card_type,
      });
      toast.success(language === 'ru' ? 'Счёт добавлен' : 'Account added');
      setDialogOpen(false);
      setFormData({
        bank_name: '',
        account_number: '',
        balance: '',
        currency: 'RUB',
        card_type: 'debit',
      });
      loadAccounts();
    } catch (error) {
      console.error('Error creating account:', error);
      const errorMessage = error.response?.data?.detail || 
                           error.message || 
                           (language === 'ru' ? 'Ошибка при добавлении счёта' : 'Error adding account');
      toast.error(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefresh = async (id) => {
    setRefreshingId(id);
    try {
      const response = await banksAPI.refresh(id);
      const change = response?.data?.change ?? 0;
      toast.success(
        language === 'ru' 
          ? `Баланс обновлён: ${change >= 0 ? '+' : ''}${Number(change).toFixed(0)} ₽`
          : `Balance updated: ${change >= 0 ? '+' : ''}${Number(change).toFixed(0)}`
      );
      loadAccounts();
    } catch (error) {
      toast.error(language === 'ru' ? 'Ошибка при обновлении' : 'Error refreshing');
    } finally {
      setRefreshingId(null);
    }
  };

  const handleConnectBank = async (bankName) => {
    setConnectingBank(bankName);
    try {
      const response = await banksAPI.connect(bankName);
      if (response.data?.authorization_url) {
        // Открываем окно авторизации банка
        window.open(response.data.authorization_url, '_blank', 'width=600,height=700');
        toast.info(
          language === 'ru' 
            ? `Откройте окно авторизации для подключения ${bankName}`
            : `Open authorization window to connect ${bankName}`
        );
      } else {
        throw new Error('No authorization URL received');
      }
    } catch (error) {
      console.error('Error connecting bank:', error);
      const errorMessage = error.response?.data?.detail || 
                           error.message || 
                           (language === 'ru' ? 'Ошибка при подключении банка' : 'Error connecting bank');
      toast.error(errorMessage);
    } finally {
      setConnectingBank(null);
    }
  };

  const formatCurrency = (amount, currency = 'RUB') => {
    return new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
      style: 'currency',
      currency: currency,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const getBankColor = (bankName) => {
    const bank = bankOptions.find(b => b.name === bankName || b.name_en === bankName);
    return bank?.color || '#6366F1';
  };

  return (
    <div className="min-h-screen bg-[#030712] text-white">
      {/* Header */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#030712]/80 border-b border-white/5 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/dashboard">
              <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <h1 className="font-heading text-2xl font-bold">
              {language === 'ru' ? 'Банковские счета' : 'Bank Accounts'}
            </h1>
          </div>
          
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="btn-primary-gradient rounded-full" data-testid="add-account-btn">
                <Plus className="w-4 h-4 mr-2" />
                {language === 'ru' ? 'Добавить счёт' : 'Add Account'}
              </Button>
            </DialogTrigger>
            <DialogContent className="bg-[#0B0F19] border-white/10 text-white">
              <DialogHeader>
                <DialogTitle className="font-heading">
                  {language === 'ru' ? 'Подключить счёт' : 'Connect Account'}
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                {/* Bank Selection */}
                <div className="space-y-2">
                  <Label>{language === 'ru' ? 'Банк' : 'Bank'}</Label>
                  <Select
                    value={formData.bank_name}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, bank_name: value }))}
                  >
                    <SelectTrigger className="bg-white/5 border-white/10" data-testid="bank-select">
                      <SelectValue placeholder={language === 'ru' ? 'Выберите банк' : 'Select bank'} />
                    </SelectTrigger>
                    <SelectContent className="bg-[#0B0F19] border-white/10">
                      {bankOptions.map((bank, index) => (
                        <SelectItem key={index} value={bank.name}>
                          <span className="flex items-center gap-3">
                            <span className="text-xl">{bank.logo}</span>
                            <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: bank.color }} />
                            <span>{bank.name}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Account Number */}
                <div className="space-y-2">
                  <Label>{language === 'ru' ? 'Номер карты/счёта' : 'Card/Account Number'}</Label>
                  <Input
                    value={formData.account_number}
                    onChange={(e) => setFormData(prev => ({ ...prev, account_number: e.target.value }))}
                    className="bg-white/5 border-white/10"
                    placeholder="**** **** **** 1234"
                    data-testid="account-number-input"
                  />
                </div>

                {/* Balance */}
                <div className="space-y-2">
                  <Label>{language === 'ru' ? 'Текущий баланс' : 'Current Balance'}</Label>
                  <Input
                    type="number"
                    value={formData.balance}
                    onChange={(e) => setFormData(prev => ({ ...prev, balance: e.target.value }))}
                    className="bg-white/5 border-white/10"
                    placeholder="0"
                    data-testid="balance-input"
                  />
                </div>

                {/* Card Type */}
                <div className="space-y-2">
                  <Label>{language === 'ru' ? 'Тип карты' : 'Card Type'}</Label>
                  <Select
                    value={formData.card_type}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, card_type: value }))}
                  >
                    <SelectTrigger className="bg-white/5 border-white/10" data-testid="card-type-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-[#0B0F19] border-white/10">
                      <SelectItem value="debit">{language === 'ru' ? 'Дебетовая' : 'Debit'}</SelectItem>
                      <SelectItem value="credit">{language === 'ru' ? 'Кредитная' : 'Credit'}</SelectItem>
                      <SelectItem value="savings">{language === 'ru' ? 'Накопительный' : 'Savings'}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Connect Bank Button - только для Тинькофф и Сбербанк */}
                {formData.bank_name && bankOptions.find(b => b.name === formData.bank_name)?.canConnect && (
                  <div className="space-y-2">
                    <Button
                      type="button"
                      className={`w-full rounded-full text-white font-semibold ${
                        formData.bank_name === 'Сбербанк' || formData.bank_name === 'Sberbank'
                          ? 'bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 border-0'
                          : formData.bank_name === 'Тинькофф' || formData.bank_name === 'Tinkoff'
                          ? 'bg-gradient-to-r from-yellow-400 to-amber-500 hover:from-yellow-500 hover:to-amber-600 border-0 text-gray-900'
                          : 'bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 border-0'
                      }`}
                      onClick={() => handleConnectBank(formData.bank_name)}
                      disabled={connectingBank === formData.bank_name}
                    >
                      {connectingBank === formData.bank_name ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          {language === 'ru' ? 'Подключение...' : 'Connecting...'}
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-4 h-4 mr-2" />
                          {language === 'ru' ? 'Подключить банк через API' : 'Connect bank via API'}
                        </>
                      )}
                    </Button>
                    <p className="text-xs text-muted-foreground text-center">
                      {language === 'ru' 
                        ? 'Для подключения нужны API ключи банка в настройках backend'
                        : 'Bank API keys required in backend settings'}
                    </p>
                  </div>
                )}

                <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 text-sm">
                  <p className="text-blue-400">
                    {language === 'ru' 
                      ? '💡 Можно добавить счёт вручную или подключить через API банка'
                      : '💡 You can add account manually or connect via bank API'}
                  </p>
                </div>

                <Button 
                  type="submit" 
                  className="w-full btn-primary-gradient rounded-full"
                  disabled={submitting}
                  data-testid="submit-account-btn"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : (language === 'ru' ? 'Добавить вручную' : 'Add Manually')}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-6xl mx-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
          </div>
        ) : accounts.length === 0 ? (
          <Card className="glass-card border-white/5">
            <CardContent className="flex flex-col items-center justify-center py-16">
              <Building2 className="w-16 h-16 text-indigo-400 mb-4" />
              <h3 className="font-heading text-xl font-bold mb-2">
                {language === 'ru' ? 'Счетов пока нет' : 'No accounts yet'}
              </h3>
              <p className="text-muted-foreground text-center mb-6">
                {language === 'ru' 
                  ? 'Добавьте банковский счёт для отслеживания баланса'
                  : 'Add a bank account to track your balance'}
              </p>
              <Button 
                onClick={() => setDialogOpen(true)}
                className="btn-primary-gradient rounded-full"
              >
                <Plus className="w-4 h-4 mr-2" />
                {language === 'ru' ? 'Добавить счёт' : 'Add Account'}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {accounts.map((account, index) => (
              <motion.div
                key={account.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <Card 
                  className="glass-card border-white/5 card-hover overflow-hidden relative"
                  data-testid={`account-${account.id}`}
                >
                  {/* Bank color accent */}
                  <div 
                    className="absolute top-0 left-0 right-0 h-1"
                    style={{ backgroundColor: getBankColor(account.bank_name) }}
                  />
                  
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div 
                          className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
                          style={{ backgroundColor: `${getBankColor(account.bank_name)}20` }}
                        >
                          {bankOptions.find(b => b.name === account.bank_name || b.name_en === account.bank_name)?.logo || '🏦'}
                        </div>
                        <div>
                          <h3 className="font-semibold">{account.bank_name}</h3>
                          <p className="text-xs text-muted-foreground">
                            {account.card_type === 'debit' && (language === 'ru' ? 'Дебетовая' : 'Debit')}
                            {account.card_type === 'credit' && (language === 'ru' ? 'Кредитная' : 'Credit')}
                            {account.card_type === 'savings' && (language === 'ru' ? 'Накопительный' : 'Savings')}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mb-4">
                      <p className="text-3xl font-bold">
                        {formatCurrency(account.balance, account.currency)}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        •••• {account.account_number.slice(-4)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground mb-4">
                      <span>{language === 'ru' ? 'Обновлено' : 'Updated'}</span>
                      <span>
                        {new Date(account.last_updated).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    </div>

                    <Button
                      variant="outline"
                      className="w-full border-white/10 hover:bg-white/5"
                      onClick={() => handleRefresh(account.id)}
                      disabled={refreshingId === account.id}
                      data-testid={`refresh-${account.id}`}
                    >
                      <RefreshCw className={`w-4 h-4 mr-2 ${refreshingId === account.id ? 'animate-spin' : ''}`} />
                      {language === 'ru' ? 'Обновить' : 'Refresh'}
                    </Button>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        )}

        {/* Info Notice */}
        {accounts.length > 0 && (
          <Card className="glass-card border-indigo-500/20 mt-6">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-indigo-500/20 flex items-center justify-center flex-shrink-0">
                <span className="text-xl">🔗</span>
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-indigo-300 mb-1">
                  {language === 'ru' ? 'Подключение банков через API' : 'Bank API Connection'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {language === 'ru' 
                    ? 'Для подключения Тинькофф или Сбербанк через API добавьте ключи в backend/.env файл. После подключения данные будут синхронизироваться автоматически.'
                    : 'To connect Tinkoff or Sberbank via API, add keys to backend/.env file. After connection, data will sync automatically.'}
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};

export default Banks;
