import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Loader2, X } from 'lucide-react';
import { Button } from '../components/ui/button';
import { useAuth } from '../context/AuthContext';
import { paymentsAPI } from '../lib/api';
import { toast } from 'sonner';

const PricingSuccess = () => {
  const [searchParams] = useSearchParams();
  const plan = searchParams.get('plan') || 'standard';
  const { language, updateUser, user } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState('loading'); // loading | success | failed

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await paymentsAPI.confirmReturn(plan);
        if (cancelled) return;
        if (res.data?.success) {
          setStatus('success');
          updateUser({ ...user, subscription_plan: res.data.plan || plan });
          toast.success(
            language === 'ru' ? 'Оплата прошла успешно! План обновлён.' : 'Payment successful! Plan updated.'
          );
        } else {
          setStatus('failed');
        }
      } catch (err) {
        if (!cancelled) setStatus('failed');
      }
    })();
    return () => { cancelled = true; };
  }, [plan, language, updateUser, user]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-[#030712] text-white flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-indigo-400 mx-auto mb-4" />
          <p className="text-muted-foreground">
            {language === 'ru' ? 'Проверяем оплату...' : 'Checking payment...'}
          </p>
        </div>
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="min-h-screen bg-[#030712] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto mb-6">
            <Check className="w-8 h-8 text-emerald-400" />
          </div>
          <h1 className="text-2xl font-heading font-bold mb-2">
            {language === 'ru' ? 'Оплата прошла успешно' : 'Payment successful'}
          </h1>
          <p className="text-muted-foreground mb-8">
            {language === 'ru'
              ? 'Ваш план подписки обновлён. Все функции доступны.'
              : 'Your subscription plan has been updated. All features are available.'}
          </p>
          <Button
            className="btn-primary-gradient w-full rounded-xl"
            onClick={() => navigate('/dashboard')}
          >
            {language === 'ru' ? 'Перейти в личный кабинет' : 'Go to Dashboard'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#030712] text-white flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center">
        <div className="w-16 h-16 rounded-full bg-rose-500/20 flex items-center justify-center mx-auto mb-6">
          <X className="w-8 h-8 text-rose-400" />
        </div>
        <h1 className="text-2xl font-heading font-bold mb-2">
          {language === 'ru' ? 'Оплата не подтверждена' : 'Payment not confirmed'}
        </h1>
        <p className="text-muted-foreground mb-8">
          {language === 'ru'
            ? 'Платёж ещё обрабатывается или произошла ошибка. Попробуйте позже или вернитесь к тарифам.'
            : 'Payment is still processing or an error occurred. Try again later or return to pricing.'}
        </p>
        <Button
          variant="outline"
          className="w-full rounded-xl border-white/10"
          onClick={() => navigate('/pricing')}
        >
          {language === 'ru' ? 'Вернуться к тарифам' : 'Back to Pricing'}
        </Button>
      </div>
    </div>
  );
};

export default PricingSuccess;
