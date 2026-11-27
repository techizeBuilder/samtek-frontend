import { useAuth } from './useAuth';

// Feature 27 (24 Nov 2026): the Company Admin's own admin pages, theirs by role (same list as the
// server's services/access/companyAccess.js CA_HRMS_FEATURES).
export const CA_HRMS_FEATURES = ['dashboard', 'employeeManagement', 'myCompany', 'pricingValue', 'operatingUnits', 'departments', 'designations', 'rolePermissions', 'taskManagement'];
// Feature 29 (24 Nov 2026): Designations are HR's; the Company Admin sees the list only (the page
// asks the server whether the no-HR-Admin fallback applies).
const CA_VIEW_ONLY = ['designations'];
const isCompanyAdminPage = (user, moduleName, featureKey, action = 'view') => user?.role === 'Company Admin'
  && String(moduleName || '').toLowerCase() === 'hrms' && CA_HRMS_FEATURES.includes(featureKey)
  && (!CA_VIEW_ONLY.includes(featureKey) || action === 'view');

export const usePermissions = () => {
  const { user } = useAuth();

  // Check if user has access to a specific module
  const hasModuleAccess = (moduleName) => {
    if (user?.role === 'Company Admin' && String(moduleName || '').toLowerCase() === 'hrms') return true; // feature 27
    if (!user || !user.permissions) return false;
    
    // Super Admin has access to everything (both variants)
    if (user.role === 'Superadmin' || user.role === 'Super Admin') return true;
    
    // Special handling for Unit Head role
    if (user.role === 'Unit Head') {
      // Unit Head permissions can be stored in either 'unitHead' or 'unitManager' module
      const unitHeadModule = user.permissions.modules?.find(module => 
        module.name === 'unitHead' || module.name === 'unitManager'
      );
      if (unitHeadModule) {
        console.log(`[DEBUG] Unit Head hasModuleAccess: Looking for module '${moduleName}' in:`, unitHeadModule);
        // Check if the requested module exists as a feature with at least view permission
        const moduleFeature = unitHeadModule.features?.find(feature => feature.key === moduleName);
        const hasAccess = moduleFeature && moduleFeature.view;
        console.log(`[DEBUG] Unit Head hasModuleAccess result for '${moduleName}':`, hasAccess, moduleFeature);
        return hasAccess;
      }
    }
    
    // Special handling for Unit Manager role
    if (user.role === 'Unit Manager') {
      // Unit Manager has permissions stored in modules array
      if (Array.isArray(user.permissions.modules)) {
        return user.permissions.modules.some(module => module.name === moduleName);
      }
    }
    
    // For other roles, check direct module access
    if (Array.isArray(user.permissions)) {
      // Simple array of module names
      return user.permissions.includes(moduleName);
    } else if (user.permissions && typeof user.permissions === 'object') {
      // Complex permissions object - check if it has modules array
      if (Array.isArray(user.permissions.modules)) {
        // Check for both singular and plural forms (e.g., 'dispatch' vs 'dispatches')
        const hasSingular = user.permissions.modules.some(module => module.name === moduleName);
        if (hasSingular) return true;
        
        // Check plural form if singular not found
        const pluralForm = moduleName.endsWith('s') ? moduleName.slice(0, -1) : moduleName + 's';
        return user.permissions.modules.some(module => module.name === pluralForm);
      } else if (user.permissions.some && typeof user.permissions.some === 'function') {
        // Legacy format - array-like permissions
        return user.permissions.some(permission => {
          if (typeof permission === 'string') {
            return permission === moduleName;
          }
          return permission.module === moduleName && permission.access;
        });
      }
    }
    
    return false;
  };  // Check if user has specific feature access with action
  const directFeatureAccess = (moduleName, featureKey, action = 'view') => {
    if (!user) return false;
    // Feature 27 (24 Nov 2026): a Company Admin's own admin pages work by role (the server agrees).
    if (isCompanyAdminPage(user, moduleName, featureKey, action)) return true;
    if (!user.permissions) return false;

    // Super Admin has access to everything (both variants)
    if (user.role === 'Superadmin' || user.role === 'Super Admin') return true;
    
    // Special handling for Unit Head role
    if (user.role === 'Unit Head') {
      // Unit Head permissions can be stored in either 'unitHead' or 'unitManager' module
      const unitHeadModule = user.permissions.modules?.find(module => 
        module.name === 'unitHead' || module.name === 'unitManager'
      );
      if (unitHeadModule) {
        console.log(`[DEBUG] Unit Head hasFeatureAccess: Looking for module '${moduleName}', feature '${featureKey}' in:`, unitHeadModule);
        // If the module is 'unitHead' or we're looking for unitManager features, look for the specific feature within it
        if (moduleName === 'unitHead' || moduleName === 'unitManager') {
          const feature = unitHeadModule.features?.find(feature => feature.key === featureKey);
          if (feature) {
            const hasAccess = feature[action] || false;
            console.log(`[DEBUG] Unit Head hasFeatureAccess result for '${moduleName}.${featureKey}.${action}':`, hasAccess, feature);
            return hasAccess;
          }
        } else {
          // For other modules, treat module names as feature keys (legacy behavior)
          const moduleFeature = unitHeadModule.features?.find(feature => feature.key === moduleName);
          if (moduleFeature) {
            const hasAccess = moduleFeature[action] || false;
            console.log(`[DEBUG] Unit Head hasFeatureAccess (legacy) result for '${moduleName}.${action}':`, hasAccess, moduleFeature);
            return hasAccess;
            return moduleFeature[action] || false;
          }
        }
      }
    }
    
    // Special handling for Unit Manager role
    if (user.role === 'Unit Manager') {
      const userModule = user.permissions.modules?.find(module => 
        module.name === moduleName
      );
      
      if (!userModule) return false;
      
      if (featureKey === 'dashboard') {
        return userModule.dashboard === true;
      }
      
      const feature = userModule.features?.find(f => f.key === featureKey);
      if (!feature) return false;
      
      return feature[action] || false;
    }
    
    // For other roles, check direct module access with both singular and plural forms
    let userModule = user.permissions.modules?.find(module => 
      module.name === moduleName
    );
    
    // If not found, try the alternate form (singular/plural)
    if (!userModule) {
      const alternateForm = moduleName.endsWith('s') ? moduleName.slice(0, -1) : moduleName + 's';
      userModule = user.permissions.modules?.find(module => 
        module.name === alternateForm
      );
    }
    
    if (!userModule) return false;
    
    if (featureKey === 'dashboard') {
      return userModule.dashboard === true;
    }
    
    const feature = userModule.features?.find(f => f.key === featureKey);
    if (!feature) return false;
    
    return feature[action] || false;
  };

  // Purchase separated from Accounts (2026-11-16, docs/purchase-separation/01-logic.md §4):
  // the old Accounts → Purchases key still opens both sides, so a user the one-time
  // move (server: separatePurchaseOnce) hasn't reached yet keeps their pages.
  const LEGACY_PURCHASE = {
    'purchase.purchases': ['accounts', 'purchases'],
    'purchase.purchaseExpenses': ['accounts', 'purchases'],
    'purchase.purchaseSettings': ['accounts', 'purchaseSettings'],
    'purchase.purchaseAuditLog': ['accounts', 'purchaseAuditLog'],
    'accounts.vendorPayments': ['accounts', 'purchases'],
    'accounts.tenderExpenses': ['accounts', 'purchases'],
  };
  const hasFeatureAccess = (moduleName, featureKey, action = 'view') => {
    if (directFeatureAccess(moduleName, featureKey, action)) return true;
    const legacy = LEGACY_PURCHASE[`${moduleName}.${featureKey}`];
    return legacy ? directFeatureAccess(legacy[0], legacy[1], action) : false;
  };

  // Get all accessible modules for sidebar rendering
  const getAccessibleModules = () => {
    if (!user || !user.permissions) return [];
    
    // Super Admin gets all modules (both variants)
    if (user.role === 'Superadmin' || user.role === 'Super Admin') {
      return [
        'dashboard', 'orders', 'manufacturing', 'production', 'dispatches', 
        'sales', 'accounts', 'inventory', 'customers', 
        'suppliers', 'purchases'
      ];
    }
    
    // Special handling for Unit Head role
    if (user.role === 'Unit Head') {
      const unitHeadModule = user.permissions.modules?.find(module => 
        module.name === 'unitHead' || module.name === 'unitManager'
      );
      if (unitHeadModule) {
        // Return the feature keys (which represent module names) that have at least view permission
        return unitHeadModule.features
          ?.filter(feature => feature.view)
          ?.map(feature => feature.key) || [];
      }
    }
    
    // Special handling for Unit Manager role
    if (user.role === 'Unit Manager') {
      // Unit Manager modules are defined differently
      return user.permissions.modules
        ?.map(module => module.name) || [];
    }
    
    // For other roles, return modules they have access to
    return user.permissions.modules
      ?.filter(module => module.dashboard)
      ?.map(module => module.name) || [];
  };

  // Get submodules/features for a specific module
  const getModuleFeatures = (moduleName) => {
    if (!user || !user.permissions) return [];
    
    const normalizedModuleName = moduleName?.toLowerCase();
    const userModule = user.permissions.modules?.find(module => 
      module.name === normalizedModuleName
    );
    
    return userModule?.features || [];
  };

  // Check specific action permission
  const canPerformAction = (moduleName, featureKey, action) => {
    return hasFeatureAccess(moduleName, featureKey, action);
  };

  // Like hasFeatureAccess, but for a feature (e.g. 'lms') that's duplicated
  // across most — but not all — modules in roleModulesConfig.js rather than
  // owned by one module. True if ANY of the user's assigned modules that
  // actually define this feature key grants the action on it. If NONE of a
  // user's modules even define the feature (e.g. HR-Admin/Company Admin,
  // whose only module 'hrms' has no 'lms' entry because they oversee
  // training company-wide rather than through one department's checkbox),
  // the catalog doesn't offer this checkbox to that role — callers should
  // combine this with whatever role-based check already gates the page for
  // those roles, since a bare `false` here isn't a real denial for them.
  const hasAnyModuleFeatureAccess = (featureKey, action = 'view') => {
    if (!user) return false;
    if (user.role === 'Superadmin' || user.role === 'Super Admin') return true;
    if (!Array.isArray(user.permissions?.modules)) return false;
    const relevantFeatures = user.permissions.modules
      .map((module) => module.features?.find((f) => f.key === featureKey))
      .filter(Boolean);
    if (relevantFeatures.length === 0) return true;
    return relevantFeatures.some((f) => f[action]);
  };

  // Check if user can manage users (for backwards compatibility)
  const canManageUsers = () => {
    return user && ['Superadmin', 'Super Admin', 'Unit Head'].includes(user.role);
  };

  // Check if user can access settings (for backwards compatibility)
  const canAccessSettings = () => {
    return user && (user.role === 'Superadmin' || user.role === 'Super Admin');
  };

  // Check if user can access all units
  const canAccessAllUnits = () => {
    if (!user || !user.permissions) return false;
    return user.role === 'Superadmin' || user.role === 'Super Admin' || user.permissions?.canAccessAllUnits;
  };

  // Get user's permission role
  const getPermissionRole = () => {
    return user?.permissions?.role || user?.role?.toLowerCase().replace(' ', '_');
  };

  return {
    hasModuleAccess,
    hasFeatureAccess,
    hasAnyModuleFeatureAccess,
    getAccessibleModules,
    getModuleFeatures,
    canPerformAction,
    canManageUsers,
    canAccessSettings,
    canAccessAllUnits,
    getPermissionRole,
    // Legacy support
    hasPermission: hasFeatureAccess,
    getUserModules: getAccessibleModules
  };
};