import React from 'react';
import { Outlet } from 'react-router-dom';

export const AuthLayout: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4 relative overflow-hidden">
      {/* Background glow effects */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />

      {/* Top Header Logo */}
      <div className="mb-6 z-10 text-center select-none">
        <img
          src="/logo-lhk-tech-dark.png"
          alt="LHK Tech"
          className="h-14 w-auto object-contain mx-auto drop-shadow-[0_0_18px_rgba(59,130,246,0.3)]"
        />
      </div>

      {/* Outlet for Form (Card) */}
      <div className="w-full max-w-md z-10">
        <Outlet />
      </div>

    </div>
  );
};
