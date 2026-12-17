import React, { useState } from 'react';
import { MessageCircle, X, ExternalLink, Headphones } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useAuthModal } from '../../contexts/AuthModalContext';

const SUPPORT_CHANNELS = {
  zaloUrl: import.meta.env.VITE_ZALO_URL?.trim() || 'https://zalo.me/0900000000',
  messengerUrl: import.meta.env.VITE_MESSENGER_URL?.trim() || 'https://m.me/lhktech.official',
  hotline: import.meta.env.VITE_SUPPORT_HOTLINE?.trim() || '1900 8888',
};

export const SupportChannelsWidget: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { user, isAdmin, isSeller } = useAuth();
  const { openAuthModal } = useAuthModal();
  const navigate = useNavigate();

  const handleOpenInternalChat = () => {
    setIsOpen(false);
    if (!user) {
      openAuthModal(
        'Chat trực tuyến với cửa hàng',
        'Vui lòng đăng nhập tài khoản khách hàng để trò chuyện trực tiếp với gian hàng.'
      );
      return;
    }
    if (!isSeller && !isAdmin) {
      navigate('/customer/messages');
    }
  };

  return (
    <div className="fixed bottom-24 sm:bottom-20 right-4 sm:right-6 z-40 flex flex-col items-end gap-2.5">
      {isOpen && (
        <div
          role="dialog"
          aria-label="Chọn kênh hỗ trợ khách hàng"
          className="w-72 max-w-[calc(100vw-2rem)] max-h-[70vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl p-3.5 text-xs text-slate-700"
        >
          <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <Headphones className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Hỗ trợ ({SUPPORT_CHANNELS.hotline})</span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng menu kênh hỗ trợ"
              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2">
            <a
              href={SUPPORT_CHANNELS.zaloUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 font-semibold transition-colors"
            >
              <span>Zalo</span>
              <ExternalLink className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            </a>

            <a
              href={SUPPORT_CHANNELS.messengerUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-semibold transition-colors"
            >
              <span>Messenger</span>
              <ExternalLink className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            </a>

            {!isSeller && !isAdmin && (
              <button
                type="button"
                onClick={handleOpenInternalChat}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 font-semibold transition-colors cursor-pointer"
              >
                <span>Chat nội bộ</span>
                <MessageCircle className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              </button>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label="Mở kênh hỗ trợ Zalo và Messenger"
        className="flex items-center gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-lg transition-colors cursor-pointer"
      >
        <MessageCircle className="w-4 h-4 shrink-0" />
        <span>Zalo / Messenger</span>
      </button>
    </div>
  );
};
