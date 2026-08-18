import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot } from 'lucide-react';

/**
 * Плавающий ИИ-помощник в правом нижнем углу:
 * милый робот, машет рукой, приветствие «Привет! Я помогу тебе во всём».
 * По клику — переход на страницу ИИ-ассистента.
 */
export default function FloatingAI({ language = 'ru' }) {
  const [hover, setHover] = useState(false);
  const greeting = language === 'ru'
    ? 'Привет! Я помогу тебе во всём'
    : "Hi! I'll help you with everything";

  return (
    <Link
      to="/dashboard/ai"
      className="fixed bottom-6 right-6 z-40 flex items-end gap-2 no-underline text-inherit"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      aria-label={greeting}
    >
      <AnimatePresence>
        {hover && (
          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            transition={{ duration: 0.2 }}
            className="mb-2 px-4 py-2 rounded-2xl rounded-br-md bg-[#0B0F19] border border-white/10 shadow-xl backdrop-blur-xl text-sm text-white max-w-[200px]"
          >
            {greeting}
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div
        className="flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg border-2 border-white/20 cursor-pointer"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.98 }}
      >
        {/* Робот: лицо + рука-машет */}
        <div className="relative flex items-center justify-center">
          <span className="text-2xl" aria-hidden>
            🤖
          </span>
          {/* Рука машет */}
          <motion.span
            className="absolute -right-1 -top-1 text-lg"
            animate={{ rotate: [0, 20, -20, 0] }}
            transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
            style={{ transformOrigin: 'left center' }}
            aria-hidden
          >
            👋
          </motion.span>
        </div>
      </motion.div>
    </Link>
  );
}
