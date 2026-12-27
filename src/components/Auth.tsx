import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { motion } from 'motion/react';
import { LogIn, UserPlus, AlertCircle, Eye, EyeOff, CheckCircle2, Moon, Sun } from 'lucide-react';

export default function Auth({ theme, toggleTheme }: { theme?: 'light' | 'dark', toggleTheme?: () => void }) {
  const { login, isPendingApproval, logout } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [isFirstRun, setIsFirstRun] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    name: ''
  });

  useEffect(() => {
    let active = true;
    fetch('/api/auth/bootstrap-status')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (active && data && data.hasUsers === false) {
          setIsFirstRun(true);
          setIsLogin(false);
        }
      })
      .catch(() => {
        // Ignore transient network check errors
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    const normalizedEmail = formData.email.trim().toLowerCase();
    if (!normalizedEmail || !formData.password) {
      setError('Please enter both your email address and password.');
      setLoading(false);
      return;
    }

    try {
      if (isLogin) {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: normalizedEmail,
            password: formData.password
          })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || 'Invalid email or password.');
          return;
        }

        if (!data.token || !data.user) {
          setError('Unable to sign in right now. Please try again.');
          return;
        }

        login(data.token, data.user);
      } else {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: normalizedEmail,
            password: formData.password,
            name: formData.name.trim()
          })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || 'Failed to register account.');
          return;
        }

        if (data.status === 'APPROVED') {
          const loginRes = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: normalizedEmail,
              password: formData.password
            })
          });
          const loginData = await loginRes.json().catch(() => ({}));
          if (loginRes.ok && loginData.token && loginData.user) {
            setIsFirstRun(false);
            login(loginData.token, loginData.user);
            return;
          }
        }

        setMessage(data.message || 'Account registered successfully! Awaiting administrator approval before signing in.');
        setIsFirstRun(false);
        setIsLogin(true);
        setFormData(prev => ({ ...prev, password: '' }));
      }
    } catch {
      setError('Unable to reach the server. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formData.email.trim().toLowerCase() })
      });
      const data = await res.json().catch(() => ({}));
      setMessage(data.message || 'If an account exists with that email, contact your administrator to reset your password.');
      setIsForgotPassword(false);
    } catch {
      setError('Unable to reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-zinc-50 dark:bg-black transition-colors duration-300 relative">
      <div className="absolute top-8 right-8">
        <button
          type="button"
          onClick={toggleTheme}
          className="p-3 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-2xl transition-colors bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm"
        >
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </div>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md space-y-8 p-10 bg-white dark:bg-[#121212] rounded-[40px] border border-zinc-200 dark:border-zinc-800/50 shadow-2xl transition-colors duration-300"
      >
        <div className="text-center space-y-3">
          <h1 className="text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
            {isForgotPassword
              ? 'Reset Password'
              : isFirstRun && !isLogin
              ? 'Setup Admin'
              : isLogin
              ? 'Welcome Back'
              : 'Create Account'}
          </h1>
          <p className="text-zinc-500 text-lg">
            {isForgotPassword
              ? 'Enter your email to request password help'
              : isFirstRun && !isLogin
              ? 'Create the first administrator account'
              : isLogin
              ? 'Sign in to manage your expenses'
              : 'Join us to start tracking your finances'}
          </p>
        </div>

        {error && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="p-4 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800/50 rounded-2xl flex items-center gap-3 text-rose-600 dark:text-rose-400"
          >
            <AlertCircle size={20} className="shrink-0" />
            <p className="text-sm font-medium">{error}</p>
          </motion.div>
        )}

        {isPendingApproval && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="p-6 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-[30px] space-y-4"
          >
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-500">
              <AlertCircle size={24} />
              <p className="text-lg font-bold">Account Pending Approval</p>
            </div>
            <p className="text-sm text-amber-700 dark:text-amber-400 leading-relaxed">
              Your account has been created successfully but is currently waiting for administrator approval.
              You will be able to access the dashboard once your account is approved.
            </p>
            <button
              type="button"
              onClick={logout}
              className="w-full py-3 bg-amber-600 text-white rounded-2xl font-bold text-sm hover:bg-amber-700 transition-colors"
            >
              Sign Out
            </button>
          </motion.div>
        )}

        {message && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="p-4 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50 rounded-2xl flex items-center gap-3 text-emerald-600 dark:text-emerald-500"
          >
            <CheckCircle2 size={20} />
            <p className="text-sm font-medium">{message}</p>
          </motion.div>
        )}

        {!isPendingApproval && (
          <form onSubmit={isForgotPassword ? handleForgotPassword : handleSubmit} className="space-y-6">
            {!isLogin && !isForgotPassword && (
              <div className="space-y-3">
                <label className="text-sm font-bold text-zinc-400 dark:text-zinc-500 ml-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-5 py-4 bg-zinc-100 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 rounded-2xl text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-700 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600 transition-all"
                  placeholder="John Doe"
                />
              </div>
            )}
            <div className="space-y-3">
              <label className="text-sm font-bold text-zinc-400 dark:text-zinc-500 ml-1">Email Address</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-5 py-4 bg-zinc-100 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 rounded-2xl text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-700 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600 transition-all"
                placeholder="name@example.com"
              />
            </div>
            {!isForgotPassword && (
              <div className="space-y-3">
                <div className="flex items-center justify-between ml-1">
                  <label className="text-sm font-bold text-zinc-400 dark:text-zinc-500">Password</label>
                  {isLogin && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setMessage('');
                        setIsForgotPassword(true);
                      }}
                      className="text-xs font-bold text-zinc-400 dark:text-zinc-600 hover:text-zinc-600 dark:hover:text-zinc-400 transition-colors"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isLogin ? 1 : 6}
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full px-5 py-4 bg-zinc-100 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 rounded-2xl text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-700 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600 transition-all pr-14"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-5 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-600 hover:text-zinc-600 dark:hover:text-zinc-400 transition-colors"
                  >
                    {showPassword ? <EyeOff size={22} /> : <Eye size={22} />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-black rounded-[20px] font-bold text-lg hover:bg-black dark:hover:bg-white transition-all flex items-center justify-center gap-3 disabled:opacity-50"
            >
              {loading ? 'Processing...' : isForgotPassword ? 'Request Reset Help' : isLogin ? (
                <><LogIn size={22} /> Sign In</>
              ) : (
                <><UserPlus size={22} /> {isFirstRun ? 'Create Admin Account' : 'Sign Up'}</>
              )}
            </button>
          </form>
        )}

        {!isPendingApproval && (
          <div className="text-center">
            {isForgotPassword ? (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setIsForgotPassword(false);
                }}
                className="text-sm font-bold text-zinc-400 dark:text-zinc-600 hover:text-zinc-600 dark:hover:text-zinc-400 transition-colors"
              >
                Back to Sign In
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMessage('');
                  setIsLogin(!isLogin);
                }}
                className="text-sm font-bold text-zinc-400 dark:text-zinc-600 hover:text-zinc-600 dark:hover:text-zinc-400 transition-colors"
              >
                {isLogin ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
              </button>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}
