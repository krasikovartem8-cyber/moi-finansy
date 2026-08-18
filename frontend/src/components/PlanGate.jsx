import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, Crown, Sparkles, ArrowRight } from 'lucide-react';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { useAuth } from '../context/AuthContext';

/**
 * PlanGate — компонент-заглушка для страниц, недоступных на текущем плане.
 * 
 * @param {string} minPlan - минимальный план для доступа: 'standard' или 'premium'
 * @param {string} featureName - название функции (для отображения)
 * @param {React.ReactNode} children - содержимое страницы (показывается если план подходит)
 */

const PLAN_LEVEL = { basic: 0, standard: 1, premium: 2 };

const PlanGate = ({ minPlan = 'standard', featureName, children }) => {
  const { subscriptionPlan, language } = useAuth();
  const currentLevel = PLAN_LEVEL[subscriptionPlan] ?? 0;
  const requiredLevel = PLAN_LEVEL[minPlan] ?? 1;

  // Если план достаточный — показываем страницу
  if (currentLevel >= requiredLevel) {
    return children;
  }

  const planNames = {
    standard: language === 'ru' ? 'Стандартный' : 'Standard',
    premium: language === 'ru' ? 'Премиум' : 'Premium',
  };

  const planGradients = {
    standard: 'from-purple-500 to-pink-500',
    premium: 'from-amber-500 to-orange-500',
  };

  const PlanIcon = minPlan === 'premium' ? Crown : Sparkles;

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="max-w-md w-full"
      >
        <Card className="glass-card border-white/10 overflow-hidden">
          {/* Gradient top bar */}
          <div className={`h-1.5 bg-gradient-to-r ${planGradients[minPlan]}`} />
          
          <CardContent className="p-8 text-center">
            {/* Lock icon */}
            <div className="relative mx-auto w-20 h-20 mb-6">
              <div className={`w-20 h-20 rounded-2xl bg-gradient-to-br ${planGradients[minPlan]} opacity-20`} />
              <div className="absolute inset-0 flex items-center justify-center">
                <Lock className="w-10 h-10 text-white/80" />
              </div>
            </div>

            {/* Title */}
            <h2 className="text-2xl font-heading font-bold text-white mb-2">
              {language === 'ru' ? 'Функция недоступна' : 'Feature Locked'}
            </h2>

            {/* Feature name */}
            <p className="text-lg text-muted-foreground mb-4">
              {featureName || (language === 'ru' ? 'Эта функция' : 'This feature')}
            </p>

            {/* Description */}
            <p className="text-sm text-muted-foreground mb-6">
              {language === 'ru' 
                ? `Доступно начиная с плана ${planNames[minPlan]}. Обновите тарифный план, чтобы разблокировать.`
                : `Available starting from the ${planNames[minPlan]} plan. Upgrade your plan to unlock.`
              }
            </p>

            {/* Current plan badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 mb-6">
              <span className="text-xs text-muted-foreground">
                {language === 'ru' ? 'Ваш план:' : 'Your plan:'}
              </span>
              <span className="text-xs font-semibold text-white capitalize">{subscriptionPlan}</span>
            </div>

            {/* Upgrade button */}
            <Link to="/pricing" className="block">
              <Button className={`w-full bg-gradient-to-r ${planGradients[minPlan]} hover:opacity-90 text-white font-semibold py-6`}>
                <PlanIcon className="w-5 h-5 mr-2" />
                {language === 'ru' ? `Перейти на ${planNames[minPlan]}` : `Upgrade to ${planNames[minPlan]}`}
                <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
};

export default PlanGate;
