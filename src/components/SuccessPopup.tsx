import { useCallback, useEffect, useId, useRef } from 'react';
import { motion, AnimatePresence, useIsPresent } from 'framer-motion';
import { fireConfetti } from '@/utils/confettiUtil';
import { Star, Heart, Sparkles } from 'lucide-react';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { useSafeTimeouts } from '@/hooks/useSafeTimeouts';
import GameExitButton from '@/components/GameExitButton';

interface SuccessPopupProps {
  isOpen: boolean;
  onClose: () => void;
  message?: string;
  level?: number;
}

const SuccessPopup = ({ isOpen, onClose, message = 'Tebrikler!', level }: SuccessPopupProps) => {
  const onCloseRef = useRef(onClose);
  const closingRef = useRef(false);
  const { safeTimeout, clearSafeTimeout } = useSafeTimeouts();
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    onCloseRef.current();
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    closingRef.current = false;
    fireConfetti({
      particleCount: 55,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#4FC3F7', '#FFD54F', '#81C784', '#F48FB1', '#B39DDB'],
    });

    const timeout = safeTimeout(close, 3000);
    return () => clearSafeTimeout(timeout);
  }, [isOpen, close, safeTimeout, clearSafeTimeout]);

  return (
    <AnimatePresence>
      {isOpen && <SuccessDialog onClose={close} message={message} level={level} />}
    </AnimatePresence>
  );
};

const SuccessDialog = ({ onClose, message, level }: Omit<SuccessPopupProps, 'isOpen'>) => {
  const isPresent = useIsPresent();
  const dialogRef = useDialogFocus(onClose, isPresent);
  const titleId = useId();
  return (
    <motion.div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm ${isPresent ? '' : 'pointer-events-none'}`}
      aria-hidden={!isPresent}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="card-playful p-8 md:p-12 text-center max-w-md mx-4 max-h-[90vh] overflow-y-auto"
        initial={{ scale: 0.3, opacity: 0, y: 50 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.3, opacity: 0, y: 50 }}
        transition={{ type: 'spring', damping: 15, stiffness: 300 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center gap-4 mb-6" aria-hidden="true">
          <div className="animate-bounce">
            <Star className="w-12 h-12 text-secondary fill-secondary" />
          </div>
          <div className="animate-pulse">
            <Heart className="w-14 h-14 text-destructive fill-destructive" />
          </div>
          <div className="animate-bounce">
            <Sparkles className="w-12 h-12 text-accent fill-accent" />
          </div>
        </div>

        <motion.h2
          id={titleId}
          className="text-3xl md:text-4xl font-extrabold text-foreground mb-4"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 400 }}
        >
          {message}
        </motion.h2>

        {level && (
          <motion.p
            className="text-xl text-muted-foreground font-semibold"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
          >
            Seviye {level} tamamlandı! 🎉
          </motion.p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            disabled={!isPresent}
            className="garden-action-primary px-5 py-2.5"
            onClick={onClose}
          >
            Devam Et
          </button>
          <GameExitButton disabled={!isPresent} />
        </div>
      </motion.div>
    </motion.div>
  );
};

export default SuccessPopup;
