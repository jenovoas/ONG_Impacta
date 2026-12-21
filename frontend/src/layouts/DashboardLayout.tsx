import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { motion } from 'framer-motion';

export const DashboardLayout: React.FC = () => {
  return (
    <div className="relative flex min-h-screen overflow-x-hidden bg-[#0c0c0c] text-[#e5e2e1]">
      <Sidebar />
      <main className="relative z-10 min-w-0 flex-1 overflow-x-hidden px-4 pb-8 pt-20 sm:px-6 sm:pt-8 lg:px-10">
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3 }}
          className="max-w-7xl mx-auto"
        >
          <Outlet />
        </motion.div>
      </main>
    </div>
  );
};

