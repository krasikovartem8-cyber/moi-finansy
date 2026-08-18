import React, { useState } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { categoriesAPI } from '../lib/api';
import { toast } from 'sonner';

const CreateCategoryDialog = ({ 
  open, 
  onOpenChange, 
  type, 
  onCategoryCreated,
  language = 'ru' 
}) => {
  const [formData, setFormData] = useState({
    name: '',
    icon: '📁',
    color: '#6366F1',
  });
  const [creating, setCreating] = useState(false);

  const icons = [
    '📁', '🍔', '🚗', '🏠', '👕', '💊', '🎬', '🎮', 
    '📚', '🏋️', '✈️', '🍕', '☕', '🎁', '💻', '📱',
    '🎨', '🎵', '🏥', '🛒', '🍔', '🍕', '🍰', '🥤',
    '🚇', '⛽', '💡', '📺', '🎪', '🏖️', '🎯', '💰'
  ];

  const colors = [
    '#6366F1', '#22C55E', '#EF4444', '#F59E0B', 
    '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error(language === 'ru' ? 'Введите название категории' : 'Enter category name');
      return;
    }
    
    setCreating(true);
    try {
      const response = await categoriesAPI.create({
        name: formData.name.trim(),
        type: type,
        icon: formData.icon,
        color: formData.color,
      });
      
      toast.success(language === 'ru' ? 'Категория создана' : 'Category created');
      setFormData({ name: '', icon: '📁', color: '#6366F1' });
      onOpenChange(false);
      
      if (onCategoryCreated) {
        onCategoryCreated(response.data);
      }
    } catch (error) {
      console.error('Error creating category:', error);
      const errorMsg = error.response?.data?.detail || 
                      (language === 'ru' ? 'Ошибка при создании категории' : 'Error creating category');
      toast.error(errorMsg);
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#0B0F19] border-white/10 text-white">
        <DialogHeader>
          <DialogTitle className="font-heading">
            {language === 'ru' ? 'Создать категорию' : 'Create Category'}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label>{language === 'ru' ? 'Название' : 'Name'}</Label>
            <Input
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              className="bg-white/5 border-white/10"
              placeholder={language === 'ru' ? 'Например: Продукты' : 'e.g., Groceries'}
              autoFocus
            />
          </div>
          
          <div className="space-y-2">
            <Label>{language === 'ru' ? 'Иконка' : 'Icon'}</Label>
            <div className="grid grid-cols-8 gap-2 max-h-32 overflow-y-auto">
              {icons.map(icon => (
                <button
                  key={icon}
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, icon }))}
                  className={`p-2 rounded-lg border transition-all ${
                    formData.icon === icon
                      ? 'border-indigo-500 bg-indigo-500/20 scale-110'
                      : 'border-white/10 hover:border-white/20'
                  }`}
                >
                  <span className="text-xl">{icon}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>{language === 'ru' ? 'Цвет' : 'Color'}</Label>
            <div className="flex gap-2 flex-wrap">
              {colors.map(color => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, color }))}
                  className={`w-10 h-10 rounded-full border-2 transition-all ${
                    formData.color === color
                      ? 'border-white scale-110'
                      : 'border-white/20 hover:border-white/40'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="flex-1"
            >
              {language === 'ru' ? 'Отмена' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              className="flex-1 btn-primary-gradient"
              disabled={creating || !formData.name.trim()}
            >
              {creating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                language === 'ru' ? 'Создать' : 'Create'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default CreateCategoryDialog;
