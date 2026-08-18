import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  Bot, Send, ArrowLeft, Sparkles, Loader2, Trash2, 
  TrendingUp, PiggyBank, Receipt, Lightbulb
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent } from '../components/ui/card';
import { ScrollArea } from '../components/ui/scroll-area';
import { useAuth } from '../context/AuthContext';
import { aiAPI } from '../lib/api';
import { translations } from '../lib/translations';
import { toast } from 'sonner';

const AIAssistant = () => {
  const { user, language } = useAuth();
  const t = translations[language];
  const messagesEndRef = useRef(null);
  
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const loadHistory = async () => {
    try {
      const response = await aiAPI.getHistory(20);
      const list = Array.isArray(response?.data) ? response.data : [];
      const formattedMessages = list.flatMap(msg => [
        { role: 'user', content: msg.user_message ?? '', timestamp: msg.timestamp },
        { role: 'assistant', content: msg.ai_response ?? '', timestamp: msg.timestamp }
      ]).filter(m => m.content !== undefined);
      setMessages(formattedMessages);
    } catch (error) {
      console.error('Error loading history:', error);
      setMessages([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage, timestamp: new Date().toISOString() }]);
    setLoading(true);

    try {
      const response = await aiAPI.sendMessage(userMessage, { language });
      if (response.data && response.data.ai_response) {
        setMessages(prev => [...prev, { 
          role: 'assistant', 
          content: response.data.ai_response, 
          timestamp: response.data.timestamp 
        }]);
      } else {
        throw new Error('Invalid response format');
      }
    } catch (error) {
      console.error('AI Assistant error:', error);
      const errorMessage = error.response?.data?.detail || 
                          error.message || 
                          (language === 'ru' 
                            ? 'Извините, произошла ошибка. Проверьте, что backend запущен и OpenAI ключ настроен.' 
                            : 'Sorry, an error occurred. Make sure backend is running and OpenAI key is configured.');
      
      setMessages(prev => [...prev, { 
        role: 'assistant', 
        content: errorMessage,
        timestamp: new Date().toISOString(),
        error: true
      }]);
      toast.error(language === 'ru' ? 'Ошибка при отправке сообщения' : 'Error sending message');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const suggestions = t.ai.suggestions;

  const quickPrompts = [
    { icon: TrendingUp, text: language === 'ru' ? 'Анализ расходов' : 'Expense analysis' },
    { icon: PiggyBank, text: language === 'ru' ? 'Советы по накоплению' : 'Savings tips' },
    { icon: Receipt, text: language === 'ru' ? 'Бюджет на месяц' : 'Monthly budget' },
    { icon: Lightbulb, text: language === 'ru' ? 'Финансовые привычки' : 'Financial habits' },
  ];

  return (
    <div className="min-h-screen bg-[#030712] text-white flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#030712]/80 border-b border-white/5 px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/dashboard">
              <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                  <Bot className="w-5 h-5" />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-[#0B0F19] animate-pulse" title={language === 'ru' ? 'В сети' : 'Online'} />
              </div>
              <div>
                <h1 className="font-heading text-lg font-bold">{t.ai.title}</h1>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {language === 'ru' ? 'На связи · готов помочь' : 'Online · ready to help'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Chat Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-6 flex flex-col">
        <ScrollArea className="flex-1 pr-4">
          {historyLoading ? (
            <div className="flex items-center justify-center h-64">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-12">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="w-20 h-20 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center mb-6"
              >
                <Sparkles className="w-10 h-10" />
              </motion.div>
              <h2 className="font-heading text-2xl font-bold mb-2">
                {language === 'ru' ? `Привет, ${user?.name || 'друг'}!` : `Hi, ${user?.name || 'there'}!`}
              </h2>
              <p className="text-muted-foreground text-center max-w-md mb-8">
                {language === 'ru' 
                  ? 'Я здесь, чтобы помочь с финансами: бюджет, накопления, анализ расходов. Спрашивай что угодно — или нажми на подсказку ниже.'
                  : 'I\'m here to help with your finances: budget, savings, spending. Ask anything — or tap a prompt below.'}
              </p>

              {/* Quick Prompts */}
              <div className="grid grid-cols-2 gap-3 w-full max-w-md">
                {quickPrompts.map((prompt, index) => (
                  <motion.button
                    key={index}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    onClick={() => setInput(prompt.text)}
                    className="flex items-center gap-3 p-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 hover:border-indigo-500/30 transition-all text-left"
                    data-testid={`quick-prompt-${index}`}
                  >
                    <prompt.icon className="w-5 h-5 text-indigo-400" />
                    <span className="text-sm">{prompt.text}</span>
                  </motion.button>
                ))}
              </div>

              {/* Suggestions */}
              <div className="mt-8 space-y-2 w-full max-w-md">
                <p className="text-sm text-muted-foreground mb-3">
                  {language === 'ru' ? 'Или попробуйте спросить:' : 'Or try asking:'}
                </p>
                {suggestions.map((suggestion, index) => (
                  <button
                    key={index}
                    onClick={() => setInput(suggestion)}
                    className="w-full text-left px-4 py-3 rounded-lg bg-white/5 hover:bg-indigo-500/10 border border-white/5 hover:border-indigo-500/20 transition-all text-sm"
                    data-testid={`suggestion-${index}`}
                  >
                    "{suggestion}"
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4 pb-4">
              {messages.map((message, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`flex gap-3 max-w-[80%] ${message.role === 'user' ? 'flex-row-reverse' : ''}`}>
                    <div className={`w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center ${
                      message.role === 'user' 
                        ? 'bg-indigo-500' 
                        : 'bg-gradient-to-br from-indigo-500 to-purple-600'
                    }`}>
                      {message.role === 'user' ? (
                        <span className="text-sm font-semibold">{user?.name?.charAt(0)?.toUpperCase()}</span>
                      ) : (
                        <Bot className="w-4 h-4" />
                      )}
                    </div>
                    <div className={`px-4 py-3 rounded-2xl ${
                      message.role === 'user'
                        ? 'bg-indigo-500 text-white rounded-tr-md'
                        : message.error
                          ? 'bg-rose-500/20 border border-rose-500/30 rounded-tl-md'
                          : 'bg-white/5 border border-white/10 rounded-tl-md'
                    }`}>
                      <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                      <p className="text-[10px] mt-1 opacity-50">
                        {new Date(message.timestamp).toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </p>
                    </div>
                  </div>
                </motion.div>
              ))}
              
              {/* Typing indicator — «живой» агент печатает */}
              {loading && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-start"
                >
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center flex-shrink-0">
                      <Bot className="w-4 h-4" />
                    </div>
                    <div className="px-4 py-3 rounded-2xl rounded-tl-md bg-white/5 border border-white/10 flex items-center gap-2">
                      <div className="flex gap-1">
                        <span className="w-2 h-2 rounded-full bg-indigo-400 typing-dot" />
                        <span className="w-2 h-2 rounded-full bg-indigo-400 typing-dot" />
                        <span className="w-2 h-2 rounded-full bg-indigo-400 typing-dot" />
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {language === 'ru' ? 'печатает...' : 'typing...'}
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}
              
              <div ref={messagesEndRef} />
            </div>
          )}
        </ScrollArea>

        {/* Input Area */}
        <div className="mt-4 pt-4 border-t border-white/5">
          <div className="flex gap-3">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={t.ai.placeholder}
              className="flex-1 bg-white/5 border-white/10 focus:border-indigo-500/50 rounded-xl py-6"
              disabled={loading}
              data-testid="ai-input"
            />
            <Button 
              onClick={handleSend}
              disabled={!input.trim() || loading}
              className="btn-primary-gradient rounded-xl px-6"
              data-testid="ai-send-btn"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Send className="w-5 h-5" />
              )}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-3 text-center">
            {language === 'ru' 
              ? 'ИИ может ошибаться. Проверяйте важную информацию.'
              : 'AI can make mistakes. Verify important information.'}
          </p>
        </div>
      </main>
    </div>
  );
};

export default AIAssistant;
