import React, { useState } from 'react';

const MAILCHIMP_JSONP_URL =
  'https://gmail.us12.list-manage.com/subscribe/post-json?u=9edfec27dbb5a33533c2453eb&id=c4487c08a7&f_id=007cece0f0';
const HONEYPOT_NAME = 'b_9edfec27dbb5a33533c2453eb_c4487c08a7';

interface MailchimpJsonpResponse {
  result?: 'success' | 'error';
  msg?: string;
}

function stripHtml(html?: string): string {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function submitMailchimpJsonp(
  url: string,
  params: Record<string, string>,
  timeoutMs = 10000
): Promise<MailchimpJsonpResponse> {
  return new Promise((resolve, reject) => {
    const callbackName = `mcCallback_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const script = document.createElement('script');
    const win = window as unknown as Record<string, unknown>;

    const cleanup = () => {
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
      delete win[callbackName];
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Hết thời gian chờ phản hồi từ Mailchimp.'));
    }, timeoutMs);

    win[callbackName] = (data: MailchimpJsonpResponse) => {
      window.clearTimeout(timer);
      cleanup();
      resolve(data);
    };

    const query = new URLSearchParams({
      ...params,
      c: callbackName,
    });

    script.src = `${url}&${query.toString()}`;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new Error('Không thể kết nối tới Mailchimp.'));
    };

    document.body.appendChild(script);
  });
}

export const MailchimpSubscribeForm: React.FC = () => {
  const [email, setEmail] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const trimmedEmail = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!trimmedEmail || !emailRegex.test(trimmedEmail)) {
      setStatus('error');
      setMessage('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }

    setStatus('loading');
    setMessage('');

    try {
      const data = await submitMailchimpJsonp(MAILCHIMP_JSONP_URL, {
        EMAIL: trimmedEmail,
        [HONEYPOT_NAME]: honeypot,
      });

      const cleanMsg = stripHtml(data.msg);

      if (data.result === 'success') {
        setStatus('success');
        setMessage(
          cleanMsg || 'Đăng ký nhận bản tin LHK Tech thành công! Vui lòng kiểm tra email của bạn.'
        );
        setEmail('');
      } else {
        setStatus('error');
        setMessage(cleanMsg || 'Không thể hoàn tất đăng ký, vui lòng kiểm tra lại email.');
      }
    } catch (err) {
      setStatus('error');
      setMessage(
        err instanceof Error ? err.message : 'Không thể gửi đăng ký lúc này, bạn thử lại nhé.'
      );
    }
  };

  return (
    <div className="w-full">
      <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-2">
        Bản tin LHK Tech
      </h4>
      <p className="text-xs text-slate-400 mb-3 leading-relaxed">
        Nhận thông tin cập nhật hệ thống, bài viết và sản phẩm mới từ LHK Tech.
      </p>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          name="EMAIL"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Nhập email của bạn..."
          required
          disabled={status === 'loading'}
          aria-label="Email Address"
          className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-700 text-slate-900 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
        />

        {/* Trường ẩn chống bot theo chuẩn form nhúng Mailchimp */}
        <div aria-hidden="true" style={{ position: 'absolute', left: '-5000px' }}>
          <input
            type="text"
            name={HONEYPOT_NAME}
            tabIndex={-1}
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            autoComplete="off"
          />
        </div>

        <button
          type="submit"
          disabled={status === 'loading'}
          className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
        >
          {status === 'loading' ? 'Đang gửi...' : 'Subscribe'}
        </button>
      </form>

      {message && (
        <p
          role="status"
          className={`mt-2 text-xs font-medium leading-snug ${
            status === 'success' ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
};

export default MailchimpSubscribeForm;