import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Download, Calendar, Loader2, PieChart as PieChartIcon
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { useAuth } from '../context/AuthContext';
import { analyticsAPI } from '../lib/api';
import { translations } from '../lib/translations';
import { toast } from 'sonner';
import { 
  PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, Tooltip, 
  ResponsiveContainer, BarChart, Bar, Legend, Area, AreaChart, CartesianGrid
} from 'recharts';

const Analytics = () => {
  const { language } = useAuth();
  const t = translations[language];
  
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('month');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const response = await analyticsAPI.get(period);
      setAnalytics(response?.data ?? null);
    } catch (error) {
      console.error('Error loading analytics:', error);
      setAnalytics({
        total_income: 0,
        total_expenses: 0,
        balance: 0,
        expenses_by_category: [],
        monthly_trends: [],
        savings_progress: 0,
      });
      toast.error(language === 'ru' ? 'Не удалось загрузить аналитику. Проверьте подключение.' : 'Failed to load analytics. Check connection.');
    } finally {
      setLoading(false);
    }
  }, [period, language]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const formatCurrency = useCallback((amount) => {
    return new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
      style: 'currency',
      currency: language === 'ru' ? 'RUB' : 'USD',
      maximumFractionDigits: 0,
    }).format(amount);
  }, [language]);

  const handleExport = useCallback(() => {
    if (!analytics) return;
    const periodLabel = period === 'week' ? (language === 'ru' ? 'неделя' : 'week') : period === 'year' ? (language === 'ru' ? 'год' : 'year') : period === 'all' ? (language === 'ru' ? 'всё время' : 'all') : (language === 'ru' ? 'месяц' : 'month');
    const rows = [
      [language === 'ru' ? 'Сводка' : 'Summary', '', ''],
      [language === 'ru' ? 'Период' : 'Period', periodLabel, ''],
      [language === 'ru' ? 'Доходы' : 'Income', '', (analytics.total_income ?? 0)],
      [language === 'ru' ? 'Расходы' : 'Expenses', '', (analytics.total_expenses ?? 0)],
      [language === 'ru' ? 'Баланс' : 'Balance', '', (analytics.balance ?? 0)],
      [],
      [language === 'ru' ? 'Расходы по категориям' : 'Expenses by category', '', ''],
      [language === 'ru' ? 'Категория' : 'Category', language === 'ru' ? 'Сумма' : 'Amount', ''],
      ...(analytics.expenses_by_category || []).map(c => [c.name, c.value, '']),
      [],
      [language === 'ru' ? 'Динамика по месяцам' : 'Monthly trends', '', ''],
      ['month', language === 'ru' ? 'Доходы' : 'Income', language === 'ru' ? 'Расходы' : 'Expenses'],
      ...(analytics.monthly_trends || []).map(r => [r.month, r.income ?? 0, r.expenses ?? 0]),
    ];
    const csv = rows.map(row => row.map(cell => (typeof cell === 'number' ? String(cell) : `"${String(cell || '').replace(/"/g, '""')}"`)).join(';')).join('\n');
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analytics_${period}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(language === 'ru' ? 'Аналитика экспортирована в CSV' : 'Analytics exported to CSV');
  }, [analytics, period, language]);

  const COLORS = ['#6366F1', '#22C55E', '#EF4444', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'];

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-[#0f172a] border border-white/15 rounded-xl p-4 shadow-2xl min-w-[160px] backdrop-blur-sm">
          <p className="text-sm font-semibold text-white mb-3 pb-2 border-b border-white/10">{label}</p>
          {payload.map((entry, index) => (
            <div key={index} className="flex justify-between items-center gap-4">
              <span className="text-sm" style={{ color: entry.color }}>{entry.name}</span>
              <span className="text-sm font-semibold text-white">{formatCurrency(entry.value)}</span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  const PieTooltip = ({ active, payload }) => {
    if (active && payload && payload.length && analytics?.expenses_by_category?.length) {
      const data = payload[0];
      const total = analytics.expenses_by_category.reduce((sum, cat) => sum + cat.value, 0);
      const percentage = ((data.value / total) * 100).toFixed(1);
      const fill = data.payload?.color || data.payload?.fill || data.color;
      return (
        <div className="bg-[#0f172a] border border-white/15 rounded-xl p-4 shadow-2xl min-w-[180px] backdrop-blur-sm">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: fill }} />
            <span className="text-sm font-semibold truncate" style={{ color: fill }}>{data.name}</span>
          </div>
          <p className="text-2xl font-bold text-white mb-2">{formatCurrency(data.value)}</p>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${percentage}%`, backgroundColor: fill }} />
            </div>
            <span className="text-sm text-muted-foreground flex-shrink-0">{percentage}%</span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-[#030712] text-white">
      {/* Header */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#030712]/80 border-b border-white/5 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/dashboard">
              <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <h1 className="font-heading text-2xl font-bold">{t.analytics.title}</h1>
          </div>
          
          <div className="flex items-center gap-4">
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="w-40 bg-white/5 border-white/10" data-testid="period-select">
                <Calendar className="w-4 h-4 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#0B0F19] border-white/10">
                <SelectItem value="week">{t.analytics.week}</SelectItem>
                <SelectItem value="month">{t.analytics.month}</SelectItem>
                <SelectItem value="year">{t.analytics.year}</SelectItem>
                <SelectItem value="all">{t.analytics.all}</SelectItem>
              </SelectContent>
            </Select>
            
            <Button variant="outline" className="border-white/10" onClick={handleExport} disabled={!analytics || loading} data-testid="export-btn">
              <Download className="w-4 h-4 mr-2" />
              {t.analytics.export}
            </Button>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-7xl mx-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary Cards — презентабельный вид */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                <Card className="overflow-hidden glass-card border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 to-transparent shadow-lg" data-testid="total-income-card">
                  <CardContent className="p-6">
                    <p className="text-muted-foreground font-medium mb-2">{t.dashboard.income}</p>
                    <p className="text-3xl font-bold text-emerald-400">
                      +{formatCurrency(analytics?.total_income || 0)}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
                <Card className="overflow-hidden glass-card border-rose-500/20 bg-gradient-to-br from-rose-500/10 to-transparent shadow-lg" data-testid="total-expenses-card">
                  <CardContent className="p-6">
                    <p className="text-muted-foreground font-medium mb-2">{t.dashboard.expenses}</p>
                    <p className="text-3xl font-bold text-rose-400">
                      −{formatCurrency(analytics?.total_expenses || 0)}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                <Card className={`overflow-hidden glass-card shadow-lg ${analytics?.balance >= 0 ? 'border-indigo-500/20 bg-gradient-to-br from-indigo-500/10 to-transparent' : 'border-rose-500/20 bg-gradient-to-br from-rose-500/10 to-transparent'}`} data-testid="balance-card">
                  <CardContent className="p-6">
                    <p className="text-muted-foreground font-medium mb-2">{t.dashboard.balance}</p>
                    <p className={`text-3xl font-bold ${analytics?.balance >= 0 ? 'text-indigo-400' : 'text-rose-400'}`}>
                      {formatCurrency(analytics?.balance || 0)}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            </div>

            {/* Charts Row — презентабельные карточки */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Динамика по месяцам */}
              <motion.div 
                initial={{ opacity: 0, y: 20, scale: 0.98 }} 
                animate={{ opacity: 1, y: 0, scale: 1 }} 
                transition={{ delay: 0.3, duration: 0.5, ease: "easeOut" }}
              >
                <Card className="overflow-hidden glass-card chart-card border-white/10 shadow-xl hover:shadow-indigo-500/5 hover:border-indigo-500/20" data-testid="monthly-trends-chart">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-heading text-xl text-white">{t.analytics.monthlyTrends}</CardTitle>
                    <p className="text-sm text-muted-foreground mt-1">{language === 'ru' ? 'Доходы и расходы по месяцам' : 'Income and expenses by month'}</p>
                  </CardHeader>
                  <CardContent className="pt-2">
                    <div className="h-80">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={analytics?.monthly_trends || []} margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
                          <defs>
                            <linearGradient id="colorIncomeAnalytics" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#22C55E" stopOpacity={0.6}/>
                              <stop offset="100%" stopColor="#22C55E" stopOpacity={0}/>
                            </linearGradient>
                            <linearGradient id="colorExpensesAnalytics" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#EF4444" stopOpacity={0.6}/>
                              <stop offset="100%" stopColor="#EF4444" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                          <XAxis dataKey="month" stroke="#64748B" fontSize={12} tick={{ fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                          <YAxis stroke="#64748B" fontSize={11} tick={{ fill: '#94A3B8' }} axisLine={false} tickLine={false} tickFormatter={(v) => { if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`; if (v >= 1000) return `${(v / 1000).toFixed(0)}k`; return v; }} />
                          <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.1)', strokeWidth: 1 }} />
                          <Legend wrapperStyle={{ paddingTop: '16px' }} iconType="circle" iconSize={10} formatter={(value) => <span className="text-sm font-medium text-white/90">{value}</span>} />
                          <Area type="monotone" dataKey="income" name={language === 'ru' ? 'Доходы' : 'Income'} stroke="#22C55E" strokeWidth={2.5} fillOpacity={1} fill="url(#colorIncomeAnalytics)" isAnimationActive={true} animationDuration={1000} animationEasing="ease-out" dot={{ fill: '#22C55E', r: 4 }} activeDot={{ r: 6, fill: '#22C55E', stroke: '#fff', strokeWidth: 2 }} />
                          <Area type="monotone" dataKey="expenses" name={language === 'ru' ? 'Расходы' : 'Expenses'} stroke="#EF4444" strokeWidth={2.5} fillOpacity={1} fill="url(#colorExpensesAnalytics)" isAnimationActive={true} animationDuration={1000} animationEasing="ease-out" dot={{ fill: '#EF4444', r: 4 }} activeDot={{ r: 6, fill: '#EF4444', stroke: '#fff', strokeWidth: 2 }} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>

              {/* Расходы по категориям */}
              <motion.div 
                initial={{ opacity: 0, y: 20, scale: 0.98 }} 
                animate={{ opacity: 1, y: 0, scale: 1 }} 
                transition={{ delay: 0.4, duration: 0.5, ease: "easeOut" }}
              >
                <Card className="overflow-hidden glass-card chart-card border-white/10 shadow-xl hover:shadow-purple-500/5 hover:border-purple-500/20" data-testid="expenses-by-category-chart">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-heading text-xl text-white">{t.analytics.expensesByCategory}</CardTitle>
                    <p className="text-sm text-muted-foreground mt-1">{language === 'ru' ? 'Структура расходов' : 'Expense breakdown'}</p>
                  </CardHeader>
                  <CardContent className="pt-2">
                    <div className="h-80 flex items-center justify-center relative">
                      {analytics?.expenses_by_category?.length > 0 ? (
                        <>
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={analytics.expenses_by_category}
                                dataKey="value"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={72}
                                outerRadius={100}
                                paddingAngle={3}
                                isAnimationActive={true}
                                animationDuration={1200}
                                animationEasing="ease-out"
                                startAngle={90}
                                endAngle={-270}
                              >
                                {analytics.expenses_by_category.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color || COLORS[index % COLORS.length]} stroke="rgba(15,23,42,0.8)" strokeWidth={2} style={{ cursor: 'pointer' }} />
                                ))}
                              </Pie>
                              <Tooltip content={<PieTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.1)' }} />
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="text-center">
                              <p className="text-xs text-muted-foreground uppercase tracking-wider">{language === 'ru' ? 'Всего' : 'Total'}</p>
                              <p className="text-2xl font-bold text-white mt-0.5">{formatCurrency(analytics.expenses_by_category.reduce((sum, cat) => sum + cat.value, 0))}</p>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="text-center py-8">
                          <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-3">
                            <PieChartIcon className="w-8 h-8 text-muted-foreground" />
                          </div>
                          <p className="text-muted-foreground font-medium">{language === 'ru' ? 'Нет данных о расходах' : 'No expense data'}</p>
                          <p className="text-sm text-muted-foreground mt-1">{language === 'ru' ? 'Добавьте транзакции с категориями' : 'Add transactions with categories'}</p>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 justify-center mt-4">
                      {analytics?.expenses_by_category?.map((cat, index) => (
                        <motion.div 
                          key={index} 
                          className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: 0.1 + index * 0.03 }}
                        >
                          <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color || COLORS[index % COLORS.length], boxShadow: `0 0 8px ${cat.color || COLORS[index % COLORS.length]}40` }} />
                          <span className="text-sm font-medium text-white/90">{cat.name}</span>
                          <span className="text-xs text-muted-foreground">
                            ({((cat.value / analytics.expenses_by_category.reduce((sum, c) => sum + c.value, 0)) * 100).toFixed(0)}%)
                          </span>
                        </motion.div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            </div>

            {/* Столбчатая диаграмма: доходы и расходы по месяцам */}
            <motion.div 
              initial={{ opacity: 0, y: 20, scale: 0.98 }} 
              animate={{ opacity: 1, y: 0, scale: 1 }} 
              transition={{ delay: 0.5, duration: 0.5, ease: "easeOut" }}
            >
              <Card className="overflow-hidden glass-card chart-card border-white/10 shadow-xl hover:shadow-indigo-500/5 hover:border-indigo-500/20" data-testid="income-vs-expenses-chart">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <CardTitle className="font-heading text-xl text-white">{t.analytics.incomeVsExpenses}</CardTitle>
                      <p className="text-sm text-muted-foreground mt-1">{language === 'ru' ? 'Сравнение по месяцам' : 'Comparison by month'}</p>
                    </div>
                    <div className="flex gap-3">
                      <span className="flex items-center gap-1.5 text-xs text-emerald-400">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> {language === 'ru' ? 'Доходы' : 'Income'}
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-rose-400">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-400" /> {language === 'ru' ? 'Расходы' : 'Expenses'}
                      </span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-2">
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics?.monthly_trends || []} barGap={12} barCategoryGap="18%" margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
                        <defs>
                          <linearGradient id="barIncome" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#22C55E" stopOpacity={1}/>
                            <stop offset="100%" stopColor="#16A34A" stopOpacity={0.9}/>
                          </linearGradient>
                          <linearGradient id="barExpenses" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#EF4444" stopOpacity={1}/>
                            <stop offset="100%" stopColor="#DC2626" stopOpacity={0.9}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                        <XAxis dataKey="month" stroke="#64748B" fontSize={12} tick={{ fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                        <YAxis stroke="#64748B" fontSize={11} tick={{ fill: '#94A3B8' }} axisLine={false} tickLine={false} tickFormatter={(v) => { if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`; if (v >= 1000) return `${(v / 1000).toFixed(0)}k`; return v; }} />
                        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                        <Bar dataKey="income" name={language === 'ru' ? 'Доходы' : 'Income'} fill="url(#barIncome)" radius={[8, 8, 0, 0]} maxBarSize={56} isAnimationActive={true} animationDuration={800} animationEasing="ease-out" />
                        <Bar dataKey="expenses" name={language === 'ru' ? 'Расходы' : 'Expenses'} fill="url(#barExpenses)" radius={[8, 8, 0, 0]} maxBarSize={56} isAnimationActive={true} animationDuration={800} animationEasing="ease-out" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Детализация расходов по категориям */}
            {analytics?.expenses_by_category?.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
                <Card className="overflow-hidden glass-card chart-card border-white/10 shadow-xl hover:shadow-indigo-500/5 hover:border-indigo-500/20">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-heading text-xl text-white">
                      {language === 'ru' ? 'Детализация расходов' : 'Expense Breakdown'}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground mt-1">{language === 'ru' ? 'По категориям' : 'By category'}</p>
                  </CardHeader>
                  <CardContent className="pt-2">
                    <div className="space-y-4">
                      {analytics.expenses_by_category.map((cat, index) => {
                        const percentage = (cat.value / analytics.total_expenses * 100) || 0;
                        return (
                          <div key={index} className="flex items-center gap-4">
                            <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color || COLORS[index % COLORS.length] }} />
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between items-baseline gap-2 mb-1.5">
                                <span className="font-medium text-white truncate">{cat.name}</span>
                                <span className="text-sm font-semibold text-white flex-shrink-0">{formatCurrency(cat.value)}</span>
                              </div>
                              <div className="h-2.5 bg-white/10 rounded-full overflow-hidden">
                                <motion.div 
                                  className="h-full rounded-full transition-all duration-700"
                                  initial={{ width: 0 }}
                                  animate={{ width: `${percentage}%` }}
                                  style={{ backgroundColor: cat.color || COLORS[index % COLORS.length] }}
                                />
                              </div>
                            </div>
                            <span className="text-sm font-medium text-muted-foreground w-10 text-right flex-shrink-0">{percentage.toFixed(0)}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default Analytics;
