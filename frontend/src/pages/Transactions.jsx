import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Plus, Trash2, ArrowUpRight, ArrowDownRight,
  Filter, Calendar, Search, Loader2
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { useAuth } from '../context/AuthContext';
import { transactionsAPI, categoriesAPI } from '../lib/api';
import { translations } from '../lib/translations';
import { toast } from 'sonner';
import CreateCategoryDialog from '../components/CreateCategoryDialog';

const Transactions = () => {
  const { language } = useAuth();
  const t = translations[language];
  
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  
  const [formData, setFormData] = useState({
    type: 'expense',
    amount: '',
    category_id: '',
    description: '',
    date: new Date().toISOString().split('T')[0],
  });
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [txRes, catRes] = await Promise.all([
        transactionsAPI.getAll({ type: filter === 'all' ? undefined : filter, limit: 100 }).catch(() => ({ data: [] })),
        categoriesAPI.getAll().catch(() => ({ data: [] })),
      ]);
      setTransactions(Array.isArray(txRes?.data) ? txRes.data : []);
      setCategories(Array.isArray(catRes?.data) ? catRes.data : []);
    } catch (error) {
      console.error('Error loading data:', error);
      setTransactions([]);
      setCategories([]);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.amount || !formData.category_id) {
      toast.error(language === 'ru' ? 'Заполните все поля' : 'Fill in all fields');
      return;
    }
    
    setSubmitting(true);
    try {
      await transactionsAPI.create({
        ...formData,
        amount: parseFloat(formData.amount),
      });
      toast.success(language === 'ru' ? 'Транзакция добавлена' : 'Transaction added');
      setDialogOpen(false);
      setFormData({
        type: 'expense',
        amount: '',
        category_id: '',
        description: '',
        date: new Date().toISOString().split('T')[0],
      });
      loadData();
    } catch (error) {
      toast.error(language === 'ru' ? 'Ошибка при добавлении' : 'Error adding transaction');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = useCallback(async (id) => {
    try {
      await transactionsAPI.delete(id);
      toast.success(language === 'ru' ? 'Транзакция удалена' : 'Transaction deleted');
      setTransactions(prev => prev.filter(tx => tx.id !== id));
    } catch (error) {
      toast.error(language === 'ru' ? 'Ошибка при удалении' : 'Error deleting transaction');
    }
  }, [language]);


  const formatCurrency = useCallback((amount) => {
    return new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
      style: 'currency',
      currency: language === 'ru' ? 'RUB' : 'USD',
      maximumFractionDigits: 0,
    }).format(amount);
  }, [language]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter(tx => {
      if (search) {
        const searchLower = search.toLowerCase();
        return tx.category_name?.toLowerCase().includes(searchLower) ||
               tx.description?.toLowerCase().includes(searchLower);
      }
      return true;
    });
  }, [transactions, search]);

  const filteredCategories = useMemo(() => {
    return categories.filter(cat => cat.type === formData.type);
  }, [categories, formData.type]);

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
            <h1 className="font-heading text-2xl font-bold">{t.transactions.title}</h1>
          </div>
          
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="btn-primary-gradient rounded-full" data-testid="add-transaction-btn">
                <Plus className="w-4 h-4 mr-2" />
                {t.transactions.add}
              </Button>
            </DialogTrigger>
            <DialogContent className="bg-[#0B0F19] border-white/10 text-white">
              <DialogHeader>
                <DialogTitle className="font-heading">
                  {language === 'ru' ? 'Новая транзакция' : 'New Transaction'}
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                {/* Type */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, type: 'expense', category_id: '' }))}
                    className={`p-4 rounded-xl border transition-all ${
                      formData.type === 'expense'
                        ? 'bg-rose-500/20 border-rose-500/50'
                        : 'border-white/10 hover:border-white/20'
                    }`}
                    data-testid="type-expense-btn"
                  >
                    <ArrowDownRight className={`w-6 h-6 mx-auto mb-2 ${formData.type === 'expense' ? 'text-rose-400' : 'text-muted-foreground'}`} />
                    <span className={formData.type === 'expense' ? 'text-rose-400' : 'text-muted-foreground'}>
                      {t.transactions.expense}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, type: 'income', category_id: '' }))}
                    className={`p-4 rounded-xl border transition-all ${
                      formData.type === 'income'
                        ? 'bg-emerald-500/20 border-emerald-500/50'
                        : 'border-white/10 hover:border-white/20'
                    }`}
                    data-testid="type-income-btn"
                  >
                    <ArrowUpRight className={`w-6 h-6 mx-auto mb-2 ${formData.type === 'income' ? 'text-emerald-400' : 'text-muted-foreground'}`} />
                    <span className={formData.type === 'income' ? 'text-emerald-400' : 'text-muted-foreground'}>
                      {t.transactions.income}
                    </span>
                  </button>
                </div>

                {/* Amount */}
                <div className="space-y-2">
                  <Label>{t.transactions.amount}</Label>
                  <Input
                    type="number"
                    value={formData.amount}
                    onChange={(e) => setFormData(prev => ({ ...prev, amount: e.target.value }))}
                    className="bg-white/5 border-white/10"
                    placeholder="0"
                    data-testid="amount-input"
                  />
                </div>

                {/* Category */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>{t.transactions.category}</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setCategoryDialogOpen(true)}
                      className="text-xs text-indigo-400 hover:text-indigo-300"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      {language === 'ru' ? 'Создать категорию' : 'Create category'}
                    </Button>
                  </div>
                  <Select
                    value={formData.category_id}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, category_id: value }))}
                  >
                    <SelectTrigger className="bg-white/5 border-white/10" data-testid="category-select">
                      <SelectValue placeholder={language === 'ru' ? 'Выберите категорию' : 'Select category'} />
                    </SelectTrigger>
                    <SelectContent className="bg-[#0B0F19] border-white/10">
                      {filteredCategories.length === 0 ? (
                        <div className="px-2 py-4 text-sm text-muted-foreground text-center">
                          {language === 'ru' ? 'Нет категорий. Создайте новую!' : 'No categories. Create one!'}
                        </div>
                      ) : (
                        filteredCategories.map(cat => (
                          <SelectItem key={cat.id} value={cat.id}>
                            <span className="flex items-center gap-2">
                              <span>{cat.icon}</span>
                              <span>{cat.name}</span>
                            </span>
                          </SelectItem>
                        ))
                      )}
                      <div className="border-t border-white/10 mt-1 pt-1">
                        <SelectItem 
                          value="__create__"
                          onSelect={(e) => {
                            e.preventDefault();
                            setCategoryDialogOpen(true);
                          }}
                          className="text-indigo-400"
                        >
                          <span className="flex items-center gap-2">
                            <Plus className="w-4 h-4" />
                            <span>{language === 'ru' ? 'Создать новую категорию' : 'Create new category'}</span>
                          </span>
                        </SelectItem>
                      </div>
                    </SelectContent>
                  </Select>
                </div>

                {/* Create Category Dialog */}
                <CreateCategoryDialog
                  open={categoryDialogOpen}
                  onOpenChange={setCategoryDialogOpen}
                  type={formData.type}
                  language={language}
                  onCategoryCreated={(newCategory) => {
                    // Обновляем список категорий
                    loadData();
                    // Автоматически выбираем созданную категорию
                    setFormData(prev => ({ ...prev, category_id: newCategory.id }));
                  }}
                />

                {/* Date */}
                <div className="space-y-2">
                  <Label>{t.transactions.date}</Label>
                  <Input
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData(prev => ({ ...prev, date: e.target.value }))}
                    className="bg-white/5 border-white/10"
                    data-testid="date-input"
                  />
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <Label>{t.transactions.description}</Label>
                  <Input
                    value={formData.description}
                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                    className="bg-white/5 border-white/10"
                    placeholder={language === 'ru' ? 'Комментарий (опционально)' : 'Comment (optional)'}
                    data-testid="description-input"
                  />
                </div>

                <Button 
                  type="submit" 
                  className="w-full btn-primary-gradient rounded-full"
                  disabled={submitting}
                  data-testid="submit-transaction-btn"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : t.transactions.add}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-6xl mx-auto p-6">
        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={language === 'ru' ? 'Поиск транзакций...' : 'Search transactions...'}
              className="pl-10 bg-white/5 border-white/10"
              data-testid="search-input"
            />
          </div>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-full sm:w-48 bg-white/5 border-white/10" data-testid="filter-select">
              <Filter className="w-4 h-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#0B0F19] border-white/10">
              <SelectItem value="all">{language === 'ru' ? 'Все' : 'All'}</SelectItem>
              <SelectItem value="income">{t.transactions.income}</SelectItem>
              <SelectItem value="expense">{t.transactions.expense}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Transactions List */}
        <Card className="glass-card border-white/5">
          <CardContent className="p-0">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
              </div>
            ) : filteredTransactions.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                {t.transactions.noTransactions}
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {filteredTransactions.map((tx, index) => (
                  <motion.div
                    key={tx.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="flex items-center justify-between p-4 hover:bg-white/5 transition-colors"
                    data-testid={`transaction-${tx.id}`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                        tx.type === 'income' ? 'bg-emerald-500/20' : 'bg-rose-500/20'
                      }`}>
                        {tx.type === 'income' ? (
                          <ArrowUpRight className="w-6 h-6 text-emerald-400" />
                        ) : (
                          <ArrowDownRight className="w-6 h-6 text-rose-400" />
                        )}
                      </div>
                      <div>
                        <div className="font-medium">{tx.category_name}</div>
                        <div className="text-sm text-muted-foreground">
                          {tx.description || (language === 'ru' ? 'Без описания' : 'No description')}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(tx.date).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US')}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className={`text-lg font-semibold ${
                        tx.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                      }`}>
                        {tx.type === 'income' ? '+' : '-'}{formatCurrency(tx.amount)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(tx.id)}
                        className="text-muted-foreground hover:text-rose-400"
                        data-testid={`delete-tx-${tx.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default Transactions;
