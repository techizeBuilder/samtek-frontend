import React, { useState } from 'react';
import Sidebar from './Sidebar';
import NavBar from './NavBar';
import { useAuth } from '@/hooks/useAuth';
import { useIconSidebar } from '@/hooks/useIconSidebar';

export default function MainLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user } = useAuth();
  // Feature 41 (2 Dec 2026): on a mouse screen the sidebar is 72 px of icons and opens OVER the page on hover,
  // so the page sits 72 px from the left and never moves (decision C). Touch tablets keep today's full sidebar.
  const iconSidebar = useIconSidebar();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} iconMode={iconSidebar} />

      <div className={iconSidebar ? 'md:ml-[72px]' : 'md:ml-80 lg:ml-72'}>
        <NavBar onSidebarToggle={() => setSidebarOpen(true)} />

        {/* Main Content - Full Width with Spacing */}
        <main className="min-h-[calc(100vh-4rem)] p-2 sm:p-6">
          <div className="max-w-screen-2xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
