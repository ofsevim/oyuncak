import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';

export default function GameExitButton({ className, disabled }: { className?: string; disabled?: boolean }) {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => navigate('/games')}
      className={cn('garden-action-secondary inline-flex items-center justify-center gap-2 px-5 py-2.5', className)}
    >
      <ArrowLeft size={16} aria-hidden="true" />
      Oyunlara Dön
    </button>
  );
}
