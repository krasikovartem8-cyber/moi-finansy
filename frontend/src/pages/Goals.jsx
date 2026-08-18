import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Plus, Target, Trash2, Edit2, Check, X, Loader2
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Progress } from '../components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { useAuth } from '../context/AuthContext';
import { savingsAPI, userAPI } from '../lib/api';
import { translations } from '../lib/translations';
import { playSuccess, playAchievement } from '../lib/sounds';
import { toast } from 'sonner';

const Goals = () => {
  const { language } = useAuth();
  const t = translations[language];
  
  const [goals, setGoals] = useState([]);
  const [balance, setBalance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [addAmount, setAddAmount] = useState({});
  const [fundingId, setFundingId] = useState(null);
  const [celebratedIds, setCelebratedIds] = useState(() => new Set());
  const [justCreatedId, setJustCreatedId] = useState(null);
  
  const [formData, setFormData] = useState({
    name: '',
    target_amount: '',
    deadline: '',
    icon: '🎯',
  });
  const [submitting, setSubmitting] = useState(false);

  const icons = ['🎯', '🏠', '🚗', '✈️', '💻', '📱', '🎓', '💍', '🏝️', '💰', '🎁', '🎮'];

  useEffect(() => {
    loadGoals();
  }, []);

  const loadGoals = async () => {
    try {
      const [goalsRes, balanceRes] = await Promise.all([
        savingsAPI.getAll().catch(() => ({ data: [] })),
        userAPI.getBalance().catch(() => ({ data: { balance: 0 } })),
      ]);
      setGoals(Array.isArray(goalsRes?.data) ? goalsRes.data : []);
      setBalance(balanceRes?.data?.balance ?? 0);
    } catch (error) {
      console.error('Error loading goals:', error);
      setGoals([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.target_amount) {
      toast.error(language === 'ru' ? 'Заполните все поля' : 'Fill in all fields');
      return;
    }
    
    setSubmitting(true);
    try {
      const res = await savingsAPI.create({
        ...formData,
        target_amount: parseFloat(formData.target_amount),
      });
      playSuccess();
      setJustCreatedId(res.data?.id ?? null);
      toast.success(language === 'ru' ? 'Цель создана' : 'Goal created');
      setDialogOpen(false);
      setFormData({ name: '', target_amount: '', deadline: '', icon: '🎯' });
      loadGoals();
      setTimeout(() => setJustCreatedId(null), 1500);
    } catch (error) {
      toast.error(language === 'ru' ? 'Ошибка при создании' : 'Error creating goal');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddToGoal = async (goalId) => {
    const amount = parseFloat(addAmount[goalId]);
    if (!amount || amount <= 0) return;
    if (balance != null && amount > balance) {
      toast.error(language === 'ru' ? 'Недостаточно средств на балансе' : 'Insufficient balance');
      return;
    }
    setFundingId(goalId);
    try {
      const prevGoal = goals.find(g => g.id === goalId);
      const wasUnder100 = prevGoal && prevGoal.progress < 100;
      await savingsAPI.fund(goalId, amount);
      if (wasUnder100) {
        const updated = await savingsAPI.getAll().then(r => (Array.isArray(r?.data) ? r.data : []).find(g => g.id === goalId));
        if (updated?.progress >= 100) {
          playAchievement();
          setCelebratedIds(prev => new Set([...prev, goalId]));
        }
      }
      toast.success(language === 'ru' ? 'Сумма переведена в цель с баланса' : 'Amount transferred from balance to goal');
      setAddAmount(prev => ({ ...prev, [goalId]: '' }));
      setEditingId(null);
      loadGoals();
    } catch (error) {
      const msg = error.response?.data?.detail || (language === 'ru' ? 'Ошибка' : 'Error');
      toast.error(typeof msg === 'string' ? msg : (language === 'ru' ? 'Недостаточно средств' : 'Insufficient funds'));
    } finally {
      setFundingId(null);
    }
  };

  const handleDelete = async (id) => {
    try {
      await savingsAPI.delete(id);
      toast.success(language === 'ru' ? 'Цель удалена' : 'Goal deleted');
      setGoals(prev => prev.filter(g => g.id !== id));
    } catch (error) {
      toast.error(language === 'ru' ? 'Ошибка при удалении' : 'Error deleting goal');
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
      style: 'currency',
      currency: language === 'ru' ? 'RUB' : 'USD',
      maximumFractionDigits: 0,
    }).format(amount);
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
              {language === 'ru' ? 'Цели накоплений' : 'Savings Goals'}
            </h1>
          </div>
          
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="btn-primary-gradient rounded-full" data-testid="add-goal-btn">
                <Plus className="w-4 h-4 mr-2" />
                {language === 'ru' ? 'Новая цель' : 'New Goal'}
              </Button>
            </DialogTrigger>
            <DialogContent className="bg-[#0B0F19] border-white/10 text-white">
              <DialogHeader>
                <DialogTitle className="font-heading">
                  {language === 'ru' ? 'Создать цель' : 'Create Goal'}
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                {/* Icon Selection */}
                <div className="space-y-2">
                  <Label>{language === 'ru' ? 'Иконка' : 'Icon'}</Label>
                  <div className="flex flex-wrap gap-2">
                    {icons.map(icon => (
                      <button
                        key={icon}
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, icon }))}
                        className={`w-10 h-10 rounded-lg text-xl flex items-center justify-center transition-all ${
                          formData.icon === icon
                            ? 'bg-indigo-500/30 border-2 border-indigo-500'
                            : 'bg-white/5 border border-white/10 hover:border-white/30'
                        }`}
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Name */}
                <div className="space-y-2">
                  <Label>{language === 'ru' ? 'Название цели' : 'Goal Name'}</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    className="bg-white/5 border-white/10"
                    placeholder={language === 'ru' ? 'Например: Новый iPhone' : 'e.g.: New iPhone'}
                    data-testid="goal-name-input"
                  />
                </div>

                {/* Target Amount */}
                <div className="space-y-2">
                  <Label>{language === 'ru' ? 'Целевая сумма' : 'Target Amount'}</Label>
                  <Input
                    type="number"
                    value={formData.target_amount}
                    onChange={(e) => setFormData(prev => ({ ...prev, target_amount: e.target.value }))}
                    className="bg-white/5 border-white/10"
                    placeholder="100000"
                    data-testid="goal-amount-input"
                  />
                </div>

                {/* Deadline */}
                <div className="space-y-2">
                  <Label>{language === 'ru' ? 'Дедлайн (опционально)' : 'Deadline (optional)'}</Label>
                  <Input
                    type="date"
                    value={formData.deadline}
                    onChange={(e) => setFormData(prev => ({ ...prev, deadline: e.target.value }))}
                    className="bg-white/5 border-white/10"
                    data-testid="goal-deadline-input"
                  />
                </div>

                <Button 
                  type="submit" 
                  className="w-full btn-primary-gradient rounded-full"
                  disabled={submitting}
                  data-testid="submit-goal-btn"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : (language === 'ru' ? 'Создать' : 'Create')}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-6xl mx-auto p-6">
        {balance != null && goals.length > 0 && (
          <div className="mb-6 p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
            <p className="text-sm text-muted-foreground">
              {language === 'ru' ? 'Доступно для перевода в цели' : 'Available to transfer to goals'}
            </p>
            <p className="text-2xl font-bold text-indigo-400">
              {formatCurrency(balance)}
            </p>
          </div>
        )}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
          </div>
        ) : goals.length === 0 ? (
          <Card className="glass-card border-white/5">
            <CardContent className="flex flex-col items-center justify-center py-16">
              <Target className="w-16 h-16 text-indigo-400 mb-4" />
              <h3 className="font-heading text-xl font-bold mb-2">
                {language === 'ru' ? 'Целей пока нет' : 'No goals yet'}
              </h3>
              <p className="text-muted-foreground text-center mb-6">
                {language === 'ru' 
                  ? 'Создайте первую цель накоплений и начните копить!'
                  : 'Create your first savings goal and start saving!'}
              </p>
              <Button 
                onClick={() => setDialogOpen(true)}
                className="btn-primary-gradient rounded-full"
              >
                <Plus className="w-4 h-4 mr-2" />
                {language === 'ru' ? 'Создать цель' : 'Create Goal'}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {goals.map((goal, index) => (
              <motion.div
                key={goal.id}
                initial={justCreatedId === goal.id ? { opacity: 0, scale: 0.8 } : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={justCreatedId === goal.id ? { type: 'spring', stiffness: 300, damping: 20 } : { delay: index * 0.1 }}
                className="relative"
              >
                {justCreatedId === goal.id && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="absolute -top-1 -right-1 z-10 w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center text-white shadow-lg"
                  >
                    <Check className="w-5 h-5" />
                  </motion.div>
                )}
                <Card className={`glass-card card-hover overflow-hidden relative ${goal.progress >= 100 ? 'ring-2 ring-emerald-500/50 border-emerald-500/30' : 'border-white/5'}`} data-testid={`goal-${goal.id}`}>
                  {goal.progress >= 100 && (
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-sm font-semibold animate-pulse">
                      {language === 'ru' ? 'Достигнуто!' : 'Achieved!'} 🎉
                    </div>
                  )}
                  {/* Progress indicator at top */}
                  <div className="h-1 bg-white/5">
                    <div 
                      className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-500"
                      style={{ width: `${goal.progress}%` }}
                    />
                  </div>
                  
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-indigo-500/20 flex items-center justify-center text-2xl">
                          {goal.icon}
                        </div>
                        <div>
                          <h3 className="font-semibold">{goal.name}</h3>
                          {goal.deadline && (
                            <p className="text-xs text-muted-foreground">
                              {language === 'ru' ? 'До' : 'By'} {new Date(goal.deadline).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US')}
                            </p>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(goal.id)}
                        className="text-muted-foreground hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>

                    <div className="space-y-3">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">
                          {language === 'ru' ? 'Накоплено' : 'Saved'}
                        </span>
                        <span className="font-semibold">
                          {formatCurrency(goal.current_amount)} / {formatCurrency(goal.target_amount)}
                        </span>
                      </div>
                      
                      <Progress value={goal.progress} className="h-3 bg-white/10" />
                      
                      <div className="flex justify-between items-center">
                        <span className={`text-lg font-bold ${
                          goal.progress >= 100 ? 'text-emerald-400' : 'text-indigo-400'
                        }`}>
                          {goal.progress.toFixed(0)}%
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {language === 'ru' ? 'Осталось' : 'Remaining'}: {formatCurrency(Math.max(0, goal.target_amount - goal.current_amount))}
                        </span>
                      </div>
                    </div>

                    {/* Add funds section */}
                    <div className="mt-4 pt-4 border-t border-white/5">
                      {editingId === goal.id ? (
                        <div className="flex flex-col gap-2">
                          {balance != null && (
                            <p className="text-xs text-muted-foreground">
                              {language === 'ru' ? 'Спишется с баланса' : 'Will be deducted from balance'}
                            </p>
                          )}
                          <div className="flex gap-2">
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              value={addAmount[goal.id] || ''}
                              onChange={(e) => setAddAmount(prev => ({ ...prev, [goal.id]: e.target.value }))}
                              className="flex-1 bg-white/5 border-white/10 h-9"
                              placeholder="0"
                              data-testid={`add-amount-${goal.id}`}
                            />
                            <Button
                              size="icon"
                              className="h-9 w-9 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400"
                              onClick={() => handleAddToGoal(goal.id)}
                              disabled={fundingId === goal.id}
                            >
                              {fundingId === goal.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-9 w-9"
                              onClick={() => setEditingId(null)}
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <Button
                          variant="outline"
                          className="w-full border-white/10 hover:bg-indigo-500/10 hover:border-indigo-500/30"
                          onClick={() => setEditingId(goal.id)}
                          data-testid={`add-to-goal-${goal.id}`}
                        >
                          <Plus className="w-4 h-4 mr-2" />
                          {language === 'ru' ? 'Пополнить' : 'Add Funds'}
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default Goals;
