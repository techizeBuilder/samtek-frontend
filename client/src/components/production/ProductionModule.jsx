import React from 'react';
import { Switch, Route, Redirect } from 'wouter';
import { ProductionProvider } from '@/contexts/ProductionContext';
import ProductionDashboard from '@/pages/production/ProductionDashboard';
import ProductionGroup from '@/pages/production/ProductionGroup';
import OrderManagement from '@/pages/production/OrderManagement';
import RepairProduction from '@/pages/production/RepairProduction';
import WorkPlanning from '@/pages/production/WorkPlanning';
import ProcessExecution from '@/pages/production/ProcessExecution';
import ManpowerTracking from '@/pages/production/ManpowerTracking';
import ProductionExpenses from '@/pages/production/ProductionExpenses';

export default function ProductionModule() {
  return (
    <ProductionProvider>
      <Switch>
        {/* Production Head routes */}
        <Route path="/production/dashboard"><ProductionDashboard /></Route>
        <Route path="/production/orders"><OrderManagement /></Route>
        <Route path="/production/repair"><RepairProduction /></Route>
        <Route path="/production/work-planning"><WorkPlanning /></Route>
        {/* Job Cards retired 2026-11-14 (feature 11): the daily plan prints per team on Work Planning. */}
        <Route path="/production/job-cards"><Redirect to="/production/work-planning" /></Route>
        <Route path="/production/process-execution"><ProcessExecution /></Route>
        <Route path="/production/manpower"><ManpowerTracking /></Route>
        <Route path="/production/production-group"><ProductionGroup /></Route>
        {/* Security P3 (4 Dec 2026): the old batch-flow Reports and Production Sheet pages are retired (in no menu; their server addresses removed). */}
        <Route path="/production/reports"><Redirect to="/production/dashboard" /></Route>
        <Route path="/production/production-sheet"><Redirect to="/production/dashboard" /></Route>
        <Route path="/production/expenses"><ProductionExpenses /></Route>
        <Route path="/production"><Redirect to="/production/dashboard" /></Route>

        {/* Super Admin production routes */}
        <Route path="/super-admin/production/dashboard"><ProductionDashboard /></Route>
        <Route path="/super-admin/production/orders"><OrderManagement /></Route>
        <Route path="/super-admin/production/repair"><RepairProduction /></Route>
        <Route path="/super-admin/production/work-planning"><WorkPlanning /></Route>
        <Route path="/super-admin/production/job-cards"><Redirect to="/super-admin/production/work-planning" /></Route>
        <Route path="/super-admin/production/process-execution"><ProcessExecution /></Route>
        <Route path="/super-admin/production/manpower"><ManpowerTracking /></Route>
        <Route path="/super-admin/production/production-group"><ProductionGroup /></Route>
        <Route path="/super-admin/production"><Redirect to="/super-admin/production/dashboard" /></Route>

        {/* Unit Head production routes */}
        <Route path="/unit-head/production/dashboard"><ProductionDashboard /></Route>
        <Route path="/unit-head/production/orders"><OrderManagement /></Route>
        <Route path="/unit-head/production/repair"><RepairProduction /></Route>
        <Route path="/unit-head/production/work-planning"><WorkPlanning /></Route>
        <Route path="/unit-head/production/job-cards"><Redirect to="/unit-head/production/work-planning" /></Route>
        <Route path="/unit-head/production/process-execution"><ProcessExecution /></Route>
        <Route path="/unit-head/production/manpower"><ManpowerTracking /></Route>
        <Route path="/unit-head/production/production-group"><ProductionGroup /></Route>
        <Route path="/unit-head/production"><Redirect to="/unit-head/production/dashboard" /></Route>
      </Switch>
    </ProductionProvider>
  );
}
