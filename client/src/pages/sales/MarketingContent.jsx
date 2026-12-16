// Sales → Marketing Content. Feature 60 slice 3 (15 Dec 2026): the library's approved material for any product, and the
// company's own files, sent to a buyer by WhatsApp or email (the same window as a lead's "Material" button, without
// a lead). Before, it shared only a product's one photo, video and brochure, and kept no record.
// server/docs/client-features-2026-12/60-marketing-library-slice3-logic.md
import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Megaphone } from 'lucide-react';
import { MaterialPanel } from '@/components/marketing/MaterialWindow';

export default function MarketingContent() {
  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Megaphone className="h-6 w-6 text-orange-600" />Marketing Content
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Find a product to see the files Marketing has approved for it, and the company's own files (certificates, company profile). Tick them and send by WhatsApp or email.
          For a lead, use the <span className="font-medium">Material</span> button on the lead: it is written on the lead's history.
        </p>
      </div>
      <Card className="border-none shadow-sm">
        <CardContent className="p-4">
          <MaterialPanel />
        </CardContent>
      </Card>
    </div>
  );
}
