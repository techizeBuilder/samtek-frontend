import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useSearch } from 'wouter';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import ProductName from '@/components/products/ProductName'; // feature 68: name, variant under it
import { productLabel, plantLabel, variantOf, picksFromLead, picksText, picksPayload } from '@/lib/productLabel'; // feature 68
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast'; // feature 80
import { sendWhatsApp } from '@/lib/whatsapp';
import { realMobile, NO_NUMBER } from '@/lib/leadMobile'; // F2
import { usePermissions } from '@/hooks/usePermissions';
import { leadApi } from '@/api/leadService';
import { provisionalNote } from '@/utils/priceProvisional';
import { apiRequest } from '@/lib/queryClient';
import { orderApi } from '@/api/orderService';
import { Country, State, City } from 'country-state-city';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import LeadRequirement from '@/components/sales/LeadRequirement';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar as CalendarPicker } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import {
  Search,
  Plus,
  Filter,
  MoreHorizontal,
  Eye,
  Edit,
  Trash2,
  Phone,
  Mail,
  MessageSquare,
  Calendar,
  User,
  Target,
  ChevronRight,
  ChevronLeft,
  X,
  History,
  CheckCircle2,
  ShieldCheck,
  Clock,
  Briefcase,
  Globe,
  MapPin,
  FileText,
  TrendingUp,
  AlertTriangle,
  Users,
  Mic,
  Volume2,
  Upload,
  FileDown,
  Pencil,
  Star,
  ThumbsUp,
  ThumbsDown,
  Settings,
  RefreshCw,
  Play,
  Square,
  PhoneCall,
  Handshake,
  Download,
  Stamp,
  CalendarClock,
  Check,
  ChevronsUpDown,
  CreditCard,
  DollarSign,
  ClipboardCheck
} from 'lucide-react';

import { cn } from '@/lib/utils';
import OrderFormModal from '@/components/sales/OrderFormModal';
import DeliveryEstimatorModal from '@/components/sales/DeliveryEstimatorModal';
// Feature 47 slice 1 (8 Dec 2026): lead discipline (result, reassign reason, qualification, team panel).
import { LeadResultDialog, ReassignDialog, QualificationDialog, TeamFollowups, LeadResultLine, LeadAdLine, LeadCampaignLine, useLeadDiscipline, resultOf, todayIndia } from '@/components/leads/leadDiscipline';
// 17 Dec 2026: a saved date's India day ('YYYY-MM-DD'), whether it was saved at UTC midnight (this ERP) or India midnight (the old system).
const indiaDay = (d) => new Date(new Date(d).getTime() + 19800000).toISOString().slice(0, 10);
import { AutoAssignButton } from '@/components/leads/AutoAssignSettings'; // feature 49
import LeadMoney from '@/components/leads/LeadMoney'; // feature 57
import { FailedLeadsButton } from '@/components/leads/FailedLeads'; // feature 50 (b)
import { RepeatBadge, BuyerMatchList } from '@/components/leads/RepeatBuyer'; // feature 51
import MaterialWindow from '@/components/marketing/MaterialWindow'; // feature 60 slice 3
// Feature 52: who may correct a lead's source / lead date (the server's services/leads/sourceLock.js SOURCE_HEADS).
const SOURCE_HEADS = ['Company Admin', 'Sales Head', 'Super Admin', 'Superadmin'];
import SendEmailModal from '@/components/email/SendEmailModal';
import LeadSettingsRequestPanel from '@/components/sales/LeadSettingsRequestPanel';
import QuotationHistoryModal from '@/components/sales/QuotationHistoryModal';
import SalesItemRequestModal from '@/components/sales/SalesItemRequestModal';
import { LEAD_TITLE_FREE_TEXT } from '@/config/leadRules'; // 25 Dec 2026: typed lead titles, while R&D's data isn't ready

// Feature 77 (18 Dec 2026): the AI Bot's own Hot / Warm / Cold for a lead it delivered (the status stays New).
const AI_CHIP = { Hot: 'bg-red-50 text-red-700 border-red-200', Warm: 'bg-amber-50 text-amber-700 border-amber-200', Cold: 'bg-sky-50 text-sky-700 border-sky-200' };
function AiLabelChip({ lead, className = '' }) {
  if (!lead?.aiLabel || !AI_CHIP[lead.aiLabel]) return null;
  return (
    <span title="The AI Bot's label when it delivered this lead" className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${AI_CHIP[lead.aiLabel]} ${className}`}>
      AI: {lead.aiLabel}
    </span>
  );
}

// Searchable single-select dropdown (Popover + Command) — used for the
// Advanced Filters' State/City pickers so a long India-wide list stays
// typeable instead of a giant scroll.
function SearchableSelect({ value, onSelect, options, placeholder, searchPlaceholder, disabled }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          disabled={disabled}
          className="w-full justify-between font-normal border-gray-300"
        >
          <span className={cn("truncate", !value && "text-gray-400")}>{value || placeholder}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            <CommandGroup>
              {options.map(opt => (
                <CommandItem
                  key={opt}
                  value={opt}
                  onSelect={() => { onSelect(opt); setOpen(false); }}
                >
                  <Check className={cn("mr-2 h-4 w-4", value === opt ? "opacity-100" : "opacity-0")} />
                  {opt}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// F3 (19 Dec 2026, marketing walkthrough): Country → State → City from the same lists as Add Lead, for Edit Buyer and
// Add contact (they were free text: "Bhopal" / " Bhopal" / "bhopal" split the Sales Funnel's Region rows). Names are
// kept (the Lead stores names). A value already saved that isn't in the lists stays, at the top of its list; a state
// with no cities in the list takes a typed city. onChange gets only the fields that changed.
const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const keepSaved = (names, v) => { const t = String(v || '').trim(); return t && !names.some((x) => sameName(x, t)) ? [t, ...names] : names; };
function LocationPicker({ country, state, city, onChange, labelClass = 'text-xs font-semibold text-gray-600 uppercase', wrapClass = 'space-y-1.5' }) {
  const countries = Country.getAllCountries();
  const c = countries.find((x) => sameName(x.name, country)) || null;
  const states = c ? State.getStatesOfCountry(c.isoCode) : [];
  const s = states.find((x) => sameName(x.name, state)) || null;
  const cities = c && s ? City.getCitiesOfState(c.isoCode, s.isoCode) : [];
  const typed = (field, placeholder) => (
    <Input value={field === 'state' ? state || '' : city || ''} placeholder={placeholder} className="h-9"
      onChange={(e) => onChange({ [field]: e.target.value })} onBlur={(e) => onChange({ [field]: e.target.value.trim() })} />
  );
  return (
    <>
      <div className={wrapClass}>
        <Label className={labelClass}>Country</Label>
        <SearchableSelect value={String(country || '').trim()} placeholder="Select country..." searchPlaceholder="Search country..."
          options={keepSaved(countries.map((x) => x.name), country)} onSelect={(v) => onChange({ country: v, state: '', city: '' })} />
      </div>
      <div className={wrapClass}>
        <Label className={labelClass}>State</Label>
        {states.length ? (
          <SearchableSelect value={String(state || '').trim()} placeholder="Select state..." searchPlaceholder="Search state..."
            options={keepSaved(states.map((x) => x.name), state)}
            onSelect={(v) => {
              // Keep the city when the new state has it (e.g. a city saved before its state was).
              const ns = states.find((x) => x.name === v);
              const keep = ns && c && City.getCitiesOfState(c.isoCode, ns.isoCode).find((x) => sameName(x.name, city));
              onChange({ state: v, city: keep ? keep.name : '' });
            }} />
        ) : typed('state', 'State')}
      </div>
      <div className={wrapClass}>
        <Label className={labelClass}>City</Label>
        {cities.length ? (
          <SearchableSelect value={String(city || '').trim()} placeholder="Select city..." searchPlaceholder="Search city..."
            options={keepSaved(cities.map((x) => x.name), city)} onSelect={(v) => onChange({ city: v })} />
        ) : typed('city', s ? 'City (not in the list)' : states.length ? 'Pick the state first, or type' : 'City')}
      </div>
    </>
  );
}
const trimLocation = (o) => ({ ...o, ...Object.fromEntries(['country', 'state', 'city'].filter((k) => typeof o[k] === 'string').map((k) => [k, o[k].trim()])) });

// Restricted-to-real-data, multi-select product/plant picker for
// "Product / Service Required" — replaces free typing entirely (confirmed
// 2026-09-03: a lead's product field must only ever hold real Product
// Master machines or Plant Master plants, never arbitrary text). Type
// toggle first (Machine/Plant), then Category + Sub Category narrow the
// list — Machine's own Category/Sub Category come from Product Master's
// classification (P-Type/Category), Plant's from Plant Master's own
// (PlantCategory/PlantSubCategory); motors are never shown regardless.
// `selected` is the same plain name-string array both call sites already
// used; `onChange` receives the next array, still joined with ", " by the
// caller into the Lead's own productRequired string field — no schema
// change. Self-contained (own queries) so it drops into both the Add Lead
// form and the Edit Lead Title modal unchanged.
// A warning only, as on the quotation (2026-11-05): never blocks, nothing saved.
function PriceProvisionalTag({ item }) {
  const note = provisionalNote(item);
  if (!note) return null;
  return <span title={note} className="text-[10px] font-semibold rounded-full border px-1.5 py-0.5 bg-amber-50 text-amber-700 border-amber-200 whitespace-nowrap">Price provisional</span>;
}

function ProductPlantPicker({ selected, onChange }) {
  const [pickerType, setPickerType] = useState('Machine');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterSubCategory, setFilterSubCategory] = useState('');
  const [search, setSearch] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);

  const { data: masterOptionsResponse } = useQuery({
    queryKey: ['rd-master-options'],
    queryFn: () => apiRequest('GET', '/api/rd/master-options'),
  });
  const masterOptions = masterOptionsResponse?.data || {};

  const { data: itemsData, isLoading: itemsLoading } = useQuery({
    queryKey: ['sales-items'],
    queryFn: () => leadApi.getItems(),
  });
  const allItems = itemsData?.items || [];

  const { data: plantsData, isLoading: plantsLoading } = useQuery({
    queryKey: ['lead-plants'],
    queryFn: () => leadApi.getPlants(),
  });
  const allPlants = (plantsData?.data || []).map((plant) => {
    const machineTotal = (plant.machines || []).reduce((sum, m) => sum + (m.item?.mrp || 0) * (m.quantity || 1), 0);
    const motorTotal = (plant.motors || []).reduce((sum, m) => sum + (m.item?.mrp || 0) * (m.quantity || 1), 0);
    return { ...plant, combinedPrice: machineTotal + motorTotal };
  });

  const categoryOptions = pickerType === 'Machine' ? (masterOptions.PType || []) : (masterOptions.PlantCategory || []);
  const subCategoryOptions = pickerType === 'Machine'
    ? (masterOptions.Category || []).filter(o => o.parentValue === filterCategory)
    : (masterOptions.PlantSubCategory || []).filter(o => o.parentValue === filterCategory);

  const selectType = (type) => {
    setPickerType(type);
    setFilterCategory('');
    setFilterSubCategory('');
  };

  const q = search.trim().toLowerCase();
  const results = pickerType === 'Machine'
    ? allItems.filter(it =>
        it.productKind !== 'Motor' &&
        !selected.some((s) => s.kind === 'Product' && s.id === String(it._id)) && // feature 68: by id, so every variant can be picked
        (!filterCategory || it.category === filterCategory) &&
        (!filterSubCategory || it.subCategory === filterSubCategory) &&
        (!q || it.name.toLowerCase().includes(q) || (it.code || '').toLowerCase().includes(q) || variantOf(it).toLowerCase().includes(q))
      )
    : allPlants.filter(p =>
        !selected.some((s) => s.kind === 'Plant' && s.id === String(p._id)) &&
        (!filterCategory || p.category === filterCategory) &&
        (!filterSubCategory || p.subCategory === filterSubCategory) &&
        (!q || p.name.toLowerCase().includes(q) || String(p.productionRate || '').toLowerCase().includes(q))
      );

  // Feature 68: a pick is { kind, id, label }; the label is the one-line text (lib/productLabel.js).
  const addPick = (kind, doc) => {
    onChange([...selected, { kind, id: String(doc._id), label: kind === 'Plant' ? plantLabel(doc) : productLabel(doc) }]);
    setSearch('');
  };
  const removePick = (idx) => onChange(selected.filter((_, i) => i !== idx));
  // 25 Dec 2026 (config/leadRules.js): a typed title part, saved as text only. A comma would split it in two (the title
  // is the chips joined with ", "), so commas become spaces; the same text twice is added once.
  const typed = search.replace(/,/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  const canType = LEAD_TITLE_FREE_TEXT && typed.length > 0;
  const addText = () => {
    if (!canType) return;
    if (!selected.some((p) => String(p.label || '').toLowerCase() === typed.toLowerCase())) onChange([...selected, { kind: 'Text', label: typed }]);
    setSearch('');
  };

  return (
    <div>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {selected.map((p, i) => {
            // Feature 68: name with the variant (a plant: its Production) under it; an old lead's text stays text.
            const doc = p.kind === 'Product' ? allItems.find(it => String(it._id) === p.id) : p.kind === 'Plant' ? allPlants.find(pl => String(pl._id) === p.id) : null;
            return (
            <span key={`${p.kind}-${p.id || p.label}-${i}`} className="inline-flex max-w-full items-center gap-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg pl-2.5 pr-1 py-0.5 text-xs font-medium">
              {doc ? <ProductName item={p.kind === 'Product' ? doc : undefined} plant={p.kind === 'Plant' ? doc : undefined} nameClassName="font-medium text-blue-800" subClassName="text-[11px] text-blue-600" /> : <span className="truncate" title={p.label}>{p.label}</span>}
              {p.kind === 'Text' && <span title="Typed, not a Product Master product" className="text-[10px] font-normal rounded-full border px-1.5 bg-white text-gray-500 border-gray-300">typed</span>}
              {p.kind === 'Product' && <PriceProvisionalTag item={doc} />}
              <button type="button" onClick={() => removePick(i)} className="rounded-full hover:bg-blue-200 p-0.5">
                <X className="h-3 w-3" />
              </button>
            </span>
            );
          })}
        </div>
      )}

      <div className="flex gap-2 mb-2">
        {['Machine', 'Plant'].map(type => (
          <button
            key={type} type="button" onClick={() => selectType(type)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${pickerType === type ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-300 hover:border-blue-300'}`}
          >
            {type}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 mb-2">
        <select
          className="border border-gray-300 rounded-md px-2 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={filterCategory}
          onChange={e => { setFilterCategory(e.target.value); setFilterSubCategory(''); }}
        >
          <option value="">All Categories</option>
          {categoryOptions.map(o => <option key={o.value} value={o.value}>{o.value}</option>)}
        </select>
        <select
          className="border border-gray-300 rounded-md px-2 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-400"
          value={filterSubCategory}
          disabled={!filterCategory}
          onChange={e => setFilterSubCategory(e.target.value)}
        >
          <option value="">{filterCategory ? 'All Sub Categories' : 'Select Category first'}</option>
          {subCategoryOptions.map(o => <option key={o.value} value={o.value}>{o.value}</option>)}
        </select>
      </div>

      <div className="relative">
        <Input
          placeholder={selected.length ? "Search to add more..." : `Search ${pickerType.toLowerCase()}...`}
          value={search}
          onChange={(e) => { setSearch(e.target.value); setShowDropdown(true); }}
          onFocus={() => setShowDropdown(true)}
          onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
          onKeyDown={(e) => { if (e.key === 'Enter' && canType) { e.preventDefault(); addText(); } }}
          className="border-gray-300"
          autoComplete="off"
        />
        <Search className="absolute right-3 top-2.5 h-4 w-4 text-gray-400" />
      </div>

      {showDropdown && (
        <div className="relative z-50">
          <div className="absolute w-full mt-1 bg-white border border-gray-200 rounded-md shadow-lg max-h-60 overflow-y-auto">
            {canType && (
              <div className="px-4 py-2 hover:bg-amber-50 cursor-pointer border-b border-gray-100 text-sm text-gray-700" onMouseDown={(e) => { e.preventDefault(); addText(); }}>
                Use "<span className="font-semibold">{typed}</span>" as typed text <span className="text-[11px] text-gray-400">(Enter)</span>
              </div>
            )}
            {itemsLoading || plantsLoading ? (
              <div className="px-4 py-3 text-sm text-gray-500 text-center flex items-center justify-center gap-2">
                <div className="h-4 w-4 border-2 border-blue-600 border-t-transparent animate-spin rounded-full" />
                Loading...
              </div>
            ) : results.length > 0 ? (
              pickerType === 'Plant' ? results.map((plant) => {
                // An active plant with a discontinued / not-yet-released
                // machine or motor inside still lists, but can't be picked
                // (server's getSalesPlants → unavailableItems).
                const blocked = plant.unavailableItems?.length > 0;
                return (
                  <div
                    key={plant._id}
                    className={`px-4 py-2 flex flex-col border-b border-gray-50 last:border-0 ${blocked ? 'opacity-60 cursor-not-allowed bg-gray-50' : 'hover:bg-blue-50 cursor-pointer'}`}
                    onMouseDown={(e) => { e.preventDefault(); if (!blocked) addPick('Plant', plant); }}
                  >
                    <ProductName plant={plant} nameClassName="text-sm font-medium text-gray-800" />
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="outline" className="text-[10px] h-4 bg-purple-50 text-purple-700 border-purple-200">Plant</Badge>
                      <span className="text-[10px] text-gray-500">{[plant.category, plant.subCategory].filter(Boolean).join(' / ')}</span>
                      {plant.combinedPrice > 0 && <span className="text-[10px] text-blue-600 font-bold ml-auto">₹{plant.combinedPrice.toLocaleString()}</span>}
                    </div>
                    {blocked && (
                      <span className="text-[10px] text-amber-700 mt-1">
                        Not available — {plant.unavailableItems.map(u => `${u.name} (${u.code}) is ${u.reason === 'Discontinued' ? 'discontinued' : 'not released'}`).join('; ')}
                      </span>
                    )}
                  </div>
                );
              }) : results.map((item) => (
                <div
                  key={item._id}
                  className="px-4 py-2 hover:bg-blue-50 cursor-pointer flex flex-col border-b border-gray-50 last:border-0"
                  onMouseDown={(e) => { e.preventDefault(); addPick('Product', item); }}
                >
                  <ProductName item={item} nameClassName="text-sm font-medium text-gray-800" />
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="outline" className="text-[10px] h-4 bg-gray-50">{item.code}</Badge>
                    <PriceProvisionalTag item={item} />
                    <span className="text-[10px] text-gray-500">{[item.category, item.subCategory].filter(Boolean).join(' / ')}</span>
                    {item.mrp > 0 && <span className="text-[10px] text-blue-600 font-bold ml-auto">₹{item.mrp}</span>}
                  </div>
                </div>
              ))
            ) : (
              <div className="px-4 py-3 text-sm text-gray-500 text-center">
                {search ? `No ${pickerType.toLowerCase()}s found matching "${search}"` : `No ${pickerType.toLowerCase()}s available for this filter`}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const Leads = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const apiSettings = user?.company?.apiSettings || null;
  const { hasFeatureAccess } = usePermissions();
  const canAddLead = hasFeatureAccess('sales', 'leads', 'add');
  const canEditLead = hasFeatureAccess('sales', 'leads', 'edit');
  const [location, setLocation] = useLocation();
  const searchString = useSearch(); // e.g. "tab=Won" — set when navigating in from the Sales Dashboard's lead cards
  const rawTab = new URLSearchParams(searchString).get('tab');
  const tabFromUrl = rawTab === 'Disqualified' ? 'Lost' : rawTab; // feature 47: old links to the renamed tab
  // Feature 65: ?import=<id> — one import's leads (the import page's "See in Leads", the import bells).
  const importFromUrl = (/^[0-9a-f]{24}$/i.test(new URLSearchParams(searchString).get('import') || '') && new URLSearchParams(searchString).get('import')) || '';

  // States
  const [activeTab, setActiveTab] = useState(tabFromUrl || 'All Active Leads');

  // Re-sync the tab whenever the URL's ?tab= changes (e.g. clicking a different
  // dashboard card while already on this page) so navigation always reflects it.
  useEffect(() => {
    if (tabFromUrl) setActiveTab(tabFromUrl);
  }, [tabFromUrl]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEstimatorOpen, setIsEstimatorOpen] = useState(false);
  const [estimateLead, setEstimateLead] = useState(null); // delivery estimate for one lead (2026-11-18)
  const [step, setStep] = useState(1); // 1: Initial check, 2: Basic info, 3: Company details
  
  // Modal States
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [isDocumentModalOpen, setIsDocumentModalOpen] = useState(false);
  const [isAddContactModalOpen, setIsAddContactModalOpen] = useState(false);
  const [isBuyerTypeModalOpen, setIsBuyerTypeModalOpen] = useState(false);
  const [isRecordingModalOpen, setIsRecordingModalOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);

  // Dialpad Modal State
  const [isDialpadOpen, setIsDialpadOpen] = useState(false);
  const [dialpadLead, setDialpadLead] = useState(null);
  const [dialpadInput, setDialpadInput] = useState('');

  // Send Email Modal State
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailModalLead, setEmailModalLead] = useState(null);

  // API Settings modal state (now just shows redirect info to Super Admin)
  const [isApiSettingsModalOpen, setIsApiSettingsModalOpen] = useState(false);

  // ─── Meeting Modal State ────────────────────────────────────────
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [meetingLead, setMeetingLead] = useState(null);
  const [meetingFormData, setMeetingFormData] = useState({
    meetingType: 'Visit',
    meetingDate: '',
    startTime: '',
    endTime: '',
    assignedTo: '',
    meetingWith: '',
    purpose: 'Sales',
    venue: '',
    onlineMeetingUrl: '',
    remarks: '',
    sendInviteEmail: false
  });
  const existingMeetingRef = useRef(null); // ref for sync access in submit handler

  // ─── Meeting Attempts Modal State ───────────────────────────────
  const [isMeetingAttemptsOpen, setIsMeetingAttemptsOpen] = useState(false);
  const [meetingAttemptsLead, setMeetingAttemptsLead] = useState(null);
  const [attemptNote, setAttemptNote] = useState('');

  // Form State for Contact Person
  const [contactFormData, setContactFormData] = useState({
    contactPerson: '',
    designation: '',
    department: '',
    email: '',
    mobile: '',
    alternateEmail: '',
    alternateMobile: '',
    address: '',
    country: 'India',
    state: '',
    city: '',
    pincode: '',
    gstNumber: '',
    dob: '',
    anniversary: ''
  });

  // State for Document Upload
  const [docType, setDocType] = useState('');
  const [docFile, setDocFile] = useState(null);
  
  // Advanced Filter State
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false);
  const [isLeadSettingsOpen, setIsLeadSettingsOpen] = useState(false);
  const [quotationHistoryLead, setQuotationHistoryLead] = useState(null);
  const [itemRequestLead, setItemRequestLead] = useState(null);
  const [limit, setLimit] = useState("20");
  const [sortBy, setSortBy] = useState("date");
  const [filters, setFilters] = useState({
    state: '',
    city: '',
    source: '',
    customerType: '',
    leadStatus: '',
    aiLabel: '', // feature 77: Hot / Warm / Cold, or 'any' AI Bot lead
    enquiryDateFrom: '',
    enquiryDateTo: '',
    nextFollowUpDateFrom: '',
    nextFollowUpDateTo: '',
    assignedTo: ''
  });
  const [appliedFilters, setAppliedFilters] = useState({});
  const [page, setPage] = useState(1);
  // Tracks the ISO code of the State picked in Advanced Filters (India-only)
  // so City's options can be looked up for that state — filters.state/city
  // themselves stay plain names, same as before, for the backend regex query.
  const [filterStateIso, setFilterStateIso] = useState('');

  // The search box asks the server only after a pause in typing (4 Dec
  // 2026): it sent one request per key.
  const debouncedSearch = useDebouncedValue(searchTerm.trim(), 400);

  // Jump back to page 1 whenever any filter/search/sort/page-size changes —
  // otherwise you could land on, say, page 4 of a now much smaller result set.
  useEffect(() => {
    setPage(1);
  }, [activeTab, debouncedSearch, limit, sortBy, appliedFilters]);

  // Form State
  const [formData, setFormData] = useState({
    email: '',
    mobile: '',
    productRequired: '',
    source: 'Direct Visit',
    describeRequirements: '',
    contactPerson: '',
    companyName: '',
    country: 'India',
    assignedTo: '',
    state: '',
    city: '',
    enquiryDate: todayIndia(), // 17 Dec: India's today (the UTC date was yesterday before 05:30)
    nextFollowUpDate: todayIndia(), // feature 72: India's today (the UTC date was yesterday before 05:30)
    designation: '',
    alternateMobile: '',
    phone: { areaCode: '+91', number: '' },
    alternatePhone: { areaCode: '+91', number: '' },
    alternateEmail: '',
    address: '',
    pincode: '',
    customerType: '',
    gstNumber: '',
    pan: '',
    iec: '',
    tan: '',
    cin: '',
    website: '',
    profile: '',
    reference: ''
  });

  const [isEditBuyerModalOpen, setIsEditBuyerModalOpen] = useState(false);
  const [isEditReqModalOpen, setIsEditReqModalOpen] = useState(false);
  const [editingLeadId, setEditingLeadId] = useState(null);
  const [existingLead, setExistingLead] = useState(null);

  // Constants
  const STAGES = [
    "Call Not Picked",
    "Contacted",
    "Product Qualified",
    "Budget Qualified",
    "Bank Funding",
    "Self Funding",
    "Sent Marketing Data",
    "Quatation Sent",
    "Visit Scheduled",
    "Visited",
    "Deal Closing",
    "Deal Won"
  ];

  const STATUSES = [
    "Hot",
    "Warm",
    "Cold",
    "Pending",
    "Star Lead",
    "Followup"
  ];

  // Pipeline stages for the progress timeline (read-only display)
  const PIPELINE_STAGES = [
    "Call Not Picked",
    "Contacted",
    "Product Qualified",
    "Budget Qualified",
    "Bank Funding",
    "Self Funding",
    "Sent Marketing Data",
    "Quatation Sent",
    "Visit Scheduled",
    "Visited",
    "Deal Closing",
    "Deal Won",
    "Service Verified",
    "Service Rejected"
  ];

  // Fallback used only until the admin-settings query resolves (or if the admin
  // has never opened Admin Settings > Lead Settings > Lead Reject Reason yet).
  const DISQUALIFY_REASONS_FALLBACK = [
    "Payment Term Is Out Of Scope",
    "Freight Charged Are High",
    "Client Is Not Responding",
    "Client Dropped His Purchase Requirement",
    "Quoted Price Is High",
    "Purchased From Local Vendor",
    "Irrelevant Product Enquiry",
    "Low/ Retail Quantity",
    "Delivery Location Is Out Of Scope",
    "Legal Issue",
    "Junk Enquiry",
    "Payment Not Received",
    "Duplicate Leads",
    "Quoted But Delaying Decision",
    "Invalid Contact Number",
    "Not Potential"
  ];

  // Helper Functions
  const formatHistoryDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
  };

  const formatNoteDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    const day = date.getDate();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthName = months[date.getMonth()];
    const year = date.getFullYear();
    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const strTime = String(hours).padStart(2, '0') + ':' + minutes + ' ' + ampm;
    return `${day}-${monthName}-${year} ${strTime}`;
  };

  const getVisitedStages = (lead) => {
    const stagesFromHistory = lead.history
      ?.filter(h => h.action === 'Lead Stage Updated')
      ?.map(h => {
        const match = h.notes?.match(/to '([^']+)'/);
        return match ? match[1] : null;
      })
      ?.filter(Boolean) || [];

    const uniqueStages = [...new Set([...stagesFromHistory, lead.stage])];
    return uniqueStages.filter(s => PIPELINE_STAGES.includes(s));
  };

  // Popup / Modal States
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [statusLead, setStatusLead] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState('');

  const [isStageModalOpen, setIsStageModalOpen] = useState(false);
  const [stageLead, setStageLead] = useState(null);
  const [selectedStage, setSelectedStage] = useState('');
  const [stageLabel, setStageLabel] = useState(''); // feature 55: Hot / Warm / Cold asked with the Contacted stage
  const [stageFollowUp, setStageFollowUp] = useState(''); // 26 Dec 2026: the next follow-up date, asked under the stage

  const [isDisqualifyModalOpen, setIsDisqualifyModalOpen] = useState(false);
  const [qualLead, setQualLead] = useState(null); // feature 47
  const [materialLead, setMaterialLead] = useState(null); // feature 60 slice 3: the Material window
  const [reassign, setReassign] = useState(null); // feature 47: { lead, to, toName }
  const [disqualifyLead, setDisqualifyLead] = useState(null);
  const [selectedDisqualify, setSelectedDisqualify] = useState('');

  const [isNotesModalOpen, setIsNotesModalOpen] = useState(false);
  const [notesLead, setNotesLead] = useState(null);
  const [newNoteContent, setNewNoteContent] = useState('');

  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyLead, setHistoryLead] = useState(null);
  const [historyFilter, setHistoryFilter] = useState('All');

  // Popup Handlers
  const handleOpenStatusModal = (lead) => {
    setStatusLead(lead);
    setSelectedStatus(lead.status || 'New');
    setIsStatusModalOpen(true);
  };

  const handleOpenStageModal = (lead) => {
    setStageLead(lead);
    // Pre-select current stage (Hot/Warm/Cold/Pending/Star Lead/Followup)
    setSelectedStage(lead.stage && STAGES.includes(lead.stage) ? lead.stage : '');
    setStageLabel('');
    // 26 Dec 2026: a date still ahead is shown and can stay; a missing or past one is asked.
    const day = lead.nextFollowUpDate ? indiaDay(lead.nextFollowUpDate) : '';
    setStageFollowUp(day >= todayIndia() ? day : '');
    setIsStageModalOpen(true);
  };

  const handleOpenDisqualifyModal = (lead) => {
    setDisqualifyLead(lead);
    setSelectedDisqualify('');
    setIsDisqualifyModalOpen(true);
  };

  const handleOpenNotesModal = (lead) => {
    setNotesLead(lead);
    setNewNoteContent('');
    setIsNotesModalOpen(true);
  };

  const handleOpenHistoryModal = (lead) => {
    setHistoryLead(lead);
    setHistoryFilter('All');
    setIsHistoryModalOpen(true);
  };

  // ─── Meeting Handlers ──────────────────────────────────────────
  const handleOpenMeetingModal = (lead) => {
    const defaultAssignedTo = lead.assignedTo?._id || lead.assignedTo || user?._id || '';
    existingMeetingRef.current = null;
    setMeetingLead(lead);
    setMeetingFormData({
      meetingType: 'Visit',
      meetingDate: '',
      startTime: '',
      endTime: '',
      assignedTo: defaultAssignedTo,
      meetingWith: lead.contactPerson || '',
      purpose: 'Sales',
      venue: '',
      onlineMeetingUrl: '',
      remarks: '',
      sendInviteEmail: false
    });
    setIsMeetingModalOpen(true);
  };

  const handleMeetingSubmit = () => {
    if (!meetingLead) return;
    if (!meetingFormData.meetingDate || !meetingFormData.startTime) {
      toast({ title: 'Required', description: 'Meeting date and start time are required', variant: 'destructive' });
      return;
    }
    saveMeetingMutation.mutate({
      leadId: meetingLead._id,
      data: meetingFormData,
      isUpdate: !!existingMeetingRef.current
    });
  };

  const handleStatusSubmit = () => {
    if (!statusLead) return;
    // Optimistic — card updates instantly via mutation's onMutate; close modal right away
    updateLeadMutation.mutate(
      {
        id: statusLead._id,
        data: { status: selectedStatus }
      },
      {
        onSuccess: () => {
          toast({ title: "Success", description: "Status updated successfully" });
        }
      }
    );
    setIsStatusModalOpen(false);
  };

  // Feature 55: moving to the Contacted stage or later asks once for Hot / Warm / Cold (the server checks it too).
  const stageAsksLabel = () => {
    const stages = discipline?.stages || [];
    const from = stages.indexOf(discipline?.settings?.contactStage);
    return !!stageLead && from > -1 && stages.indexOf(selectedStage) >= from && selectedStage !== 'Deal Won' && selectedStage !== stageLead.stage
      && ['Open', 'Nurture'].includes(resultOf(stageLead, RESULT_REASONS))
      && !stageLead.firstLabel && !['Hot', 'Warm', 'Cold', 'Star Lead'].includes(stageLead.status);
  };

  // 26 Dec 2026 (the client): the server changes the stage of an open lead with an owner only when its follow-up date is
  // today or later (feature 47). The date had to be set on the card first, and the lead then left its tab (Pending /
  // Today's Follow-up) before its stage was changed. Now it is asked here, under the stage, and one Submit saves both.
  const stageAsksFollowUp = () => !!stageLead?.assignedTo && resultOf(stageLead, RESULT_REASONS) === 'Open';
  const stageFollowUpMissing = () => stageAsksFollowUp()
    && (stageFollowUp ? stageFollowUp < todayIndia() : !!selectedStage && selectedStage !== stageLead.stage);

  // Feature 80: reaching the Qualified stage (or later) from before it with no Product Master product picked → a reminder
  // (not compulsory), so the Sales Funnel's "Product picked" tab can count the lead.
  const stageNeedsPickReminder = () => {
    const stages = discipline?.stages || [];
    const q = stages.indexOf(discipline?.settings?.qualifiedStage || 'Product Qualified');
    if (!stageLead || q < 0 || stages.indexOf(selectedStage) < q || stages.indexOf(stageLead.stage) >= q) return false;
    return !(stageLead.productPicks || []).some((p) => p?.kind === 'Product');
  };

  const handleStageSubmit = () => {
    if (!stageLead || !selectedStage) return;
    const asksLabel = stageAsksLabel();
    if ((asksLabel && !stageLabel) || stageFollowUpMissing()) return;
    // 'Deal Won' stage follows the same payment-verification rule as the Deal Won button
    if (selectedStage === 'Deal Won' &&
        stageLead.paymentCheckStatus !== 'Paid' &&
        stageLead.paymentCheckStatus !== 'Partially Paid') {
      toast({
        title: "Payment Verification Required",
        description: "Stage can be set to 'Deal Won' only after payment is verified by Accounts. Partial payment is also accepted.",
        variant: "destructive"
      });
      return;
    }
    // Stage stores Hot/Warm/Cold/Pending/Star Lead/Followup in lead.stage field
    // Never overwrite system status (Won, New, etc.)
    // Optimistic — card updates instantly via mutation's onMutate; close modal right away
    const pickReminder = stageNeedsPickReminder(), lead = stageLead; // feature 80
    const newDate = stageAsksFollowUp() && stageFollowUp && stageFollowUp !== (lead.nextFollowUpDate ? indiaDay(lead.nextFollowUpDate) : '');
    updateLeadMutation.mutate(
      {
        id: stageLead._id,
        data: { stage: selectedStage, ...(asksLabel ? { status: stageLabel } : {}), ...(newDate ? { nextFollowUpDate: stageFollowUp } : {}) }
      },
      {
        onSuccess: () => {
          // Feature 80: one toast at a time on this page, so the reminder is the success toast itself.
          if (!pickReminder) toast({ title: "Success", description: newDate ? "Stage and next follow-up date updated" : "Stage updated successfully" });
          else toast({
            title: "Stage updated · no product picked",
            description: "Pick the product from the Product Master, so the Sales Funnel shows it.",
            duration: 10000,
            action: <ToastAction altText="Pick product" onClick={() => handleEditReqClick(lead)}>Pick product</ToastAction>,
          });
        }
      }
    );
    setIsStageModalOpen(false);
  };

  const handleDisqualifySubmit = () => {
    if (!disqualifyLead || !selectedDisqualify) {
      toast({ title: "Required", description: "Please select a reason", variant: "destructive" });
      return;
    }
    // Optimistic — card updates instantly via mutation's onMutate; close modal right away
    updateLeadMutation.mutate(
      {
        id: disqualifyLead._id,
        data: { status: selectedDisqualify }
      },
      {
        onSuccess: () => {
          toast({ title: "Success", description: "Lead disqualified successfully" });
        }
      }
    );
    setIsDisqualifyModalOpen(false);
  };

  const handleNoteSubmit = () => {
    if (!notesLead || !newNoteContent.trim()) {
      toast({ title: "Required", description: "Note content cannot be empty", variant: "destructive" });
      return;
    }
    const newNote = {
      content: newNoteContent.trim(),
      userName: user?.fullName || user?.username || 'System User',
      userId: user?._id,
      createdAt: new Date().toISOString()
    };
    const updatedNotes = [...(notesLead.notes || []), newNote];
    updateLeadMutation.mutate(
      {
        id: notesLead._id,
        data: { notes: updatedNotes }
      },
      {
        onSuccess: (data) => {
          toast({ title: "Success", description: "Note added successfully" });
          setNewNoteContent('');
          const updatedLead = data?.lead || { ...notesLead, notes: updatedNotes };
          setNotesLead(updatedLead);
        }
      }
    );
  };

  // Closure Date / Deal Value Modal
  const [isClosureDealModalOpen, setIsClosureDealModalOpen] = useState(false);
  const [closureDealFormData, setClosureDealFormData] = useState({
    closureDate: '',
    dealValue: '',
    currency: 'INR'
  });
  
  const [reqFormData, setReqFormData] = useState({
    productRequired: '',
    describeRequirements: ''
  });
  // Edit Lead Title modal's own picks — same array-of-names shape
  // selectedProducts uses for Add Lead, kept separate since it's a
  // different dialog/lead-editing session.
  const [editSelectedProducts, setEditSelectedProducts] = useState([]);

  // View Checklist Modal (for Sales Employee to see verification status)
  const [isViewChecklistModalOpen, setIsViewChecklistModalOpen] = useState(false);
  const [viewingChecklistOrder, setViewingChecklistOrder] = useState(null);
  const [viewingChecklistLoading, setViewingChecklistLoading] = useState(false);

  const handleViewChecklistStatus = async (lead) => {
    setViewingChecklistLoading(true);
    setIsViewChecklistModalOpen(true);
    setViewingChecklistOrder(null);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/orders/by-lead/${lead._id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success && data.order) {
        setViewingChecklistOrder(data.order);
      } else {
        toast({
          title: "Not Found",
          description: data.message || "No order associated with this deal was found.",
          variant: "destructive"
        });
        setIsViewChecklistModalOpen(false);
      }
    } catch (e) {
      toast({
        title: "Error",
        description: "Failed to fetch checklist details.",
        variant: "destructive"
      });
      setIsViewChecklistModalOpen(false);
    } finally {
      setViewingChecklistLoading(false);
    }
  };

  // Order Form modal (post Deal-Verification paperwork, Sales Order Form to Account)
  const [isOrderFormModalOpen, setIsOrderFormModalOpen] = useState(false);
  const [orderFormOrder, setOrderFormOrder] = useState(null);
  const [orderFormLead, setOrderFormLead] = useState(null);

  const handleOpenOrderFormModal = async (lead) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/orders/by-lead/${lead._id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success && data.order) {
        setOrderFormOrder(data.order);
        setOrderFormLead(lead);
        setIsOrderFormModalOpen(true);
      } else {
        toast({
          title: "Not Found",
          description: data.message || "No order associated with this deal was found.",
          variant: "destructive"
        });
      }
    } catch (e) {
      toast({ title: "Error", description: "Failed to load order for this lead.", variant: "destructive" });
    }
  };

  // Won Checklist Modal — points are configured by Super Admin under
  // Settings > Lead Settings > Sales Checklist. salesChecklistConfig itself
  // is derived further below (once adminSettingsData is fetched) but is
  // safe to reference here since it's only read inside handlers/JSX that
  // run after the whole component has rendered at least once.
  const [isWonChecklistModalOpen, setIsWonChecklistModalOpen] = useState(false);
  const [wonChecklistLead, setWonChecklistLead] = useState(null);
  const [salesChecklist, setSalesChecklist] = useState({});
  // Feature 43 (2 Dec 2026): the warranty of the product this lead names (set by the Company Admin on Pricing Value).
  // { loading } | { product: {code,name} | null, warranty: {months,type,terms,confirmed} | null }
  const [dealWarranty, setDealWarranty] = useState(null);

  const handleOpenWonChecklistModal = (lead) => {
    setWonChecklistLead(lead);
    const initial = {};
    salesChecklistConfig.forEach(cfg => {
      // 'advancePayment' is pre-checked and pre-filled from the lead's own
      // advance amount — same special-cased default this always had.
      if (cfg.key === 'advancePayment') {
        initial[cfg.key] = { checked: true, value: lead.advancedPaymentAmount || 0 };
      } else {
        initial[cfg.key] = { checked: false, value: cfg.valueType === 'number' ? 0 : '' };
      }
    });
    setSalesChecklist(initial);
    setIsWonChecklistModalOpen(true);
    // Feature 43: pre-fill the warranty point with the product's warranty.
    setDealWarranty({ loading: true });
    apiRequest('GET', `/api/leads/${lead._id}/product-warranty`)
      .then((r) => {
        setDealWarranty({ product: r.product, warranty: r.warranty });
        if (r.warranty) {
          setSalesChecklist((p) => (p.warranty ? { ...p, warranty: { ...p.warranty, months: r.warranty.months } } : p));
        }
      })
      .catch(() => setDealWarranty({ product: null, warranty: null }));
  };

  const handleWonChecklistSubmit = () => {
    if (!wonChecklistLead) return;
    // Every configured checklist point must be confirmed — the Service team
    // verifies each declared point afterward, so an unconfirmed one here
    // would leave them with nothing to check against.
    const missing = salesChecklistConfig.filter(cfg => !salesChecklist[cfg.key]?.checked);
    if (missing.length > 0) {
      toast({
        title: "Required",
        description: `Please confirm all checklist points before marking the deal as Won: ${missing.map(c => c.label).join(', ')}`,
        variant: "destructive"
      });
      return;
    }
    // Feature 43: a warranty different from the product's needs a reason (the server checks it too).
    const wPoint = salesChecklist.warranty;
    const productMonths = dealWarranty?.warranty?.months;
    if (wPoint?.checked && productMonths != null && wPoint.months !== '' && wPoint.months != null
      && Number(wPoint.months) !== productMonths && !String(wPoint.reason || '').trim()) {
      toast({ title: "Reason needed", description: `The warranty you promised (${wPoint.months} months) differs from the product's (${productMonths} months). Write why.`, variant: "destructive" });
      return;
    }
    markAsWonMutation.mutate({
      id: wonChecklistLead._id,
      salesChecklist
    }, {
      onSuccess: () => {
        setIsWonChecklistModalOpen(false);
        setWonChecklistLead(null);
      }
    });
  };

  const handleOpenClosureDealModal = (lead) => {
    setEditingLeadId(lead._id);
    setClosureDealFormData({
      closureDate: lead.closureDate
        ? indiaDay(lead.closureDate) // 17 Dec: its India day (old-system dates are India midnight)
        : '',
      dealValue: lead.dealValue || '',
      currency: 'INR'
    });
    setIsClosureDealModalOpen(true);
  };

  const handleSaveClosureDeal = () => {
    if (!editingLeadId) return;
    updateLeadMutation.mutate(
      {
        id: editingLeadId,
        data: {
          closureDate: closureDealFormData.closureDate || null,
          dealValue: closureDealFormData.dealValue
            ? Number(closureDealFormData.dealValue)
            : 0
        }
      },
      {
        onSuccess: () => {
          toast({ title: 'Success', description: 'Closure date & deal value updated' });
          setIsClosureDealModalOpen(false);
        }
      }
    );
  };

  // Tabs for status filtering — Cruncher sees Unassigned Leads tab
  const isCruncher = user?.designationId?.name === 'Cruncher' || user?.designation === 'Cruncher';
  const isSalesHead = ['Sales Head', 'Manager', 'Super Admin', 'Superadmin'].includes(user?.role);
  // Who may give a lead to someone (the server checks it too). Browser test 14 Dec: Edit let a salesperson pick.
  const canMoveLead = isCruncher || isSalesHead || user?.role === 'Company Admin';
  // A cruncher passes on their own leads without giving a reason (the user, 14 Dec; the server has the same rule).
  const passesOn = (ownerId) => isCruncher && !!ownerId && String(ownerId) === String(user?.id || user?._id);

  const tabs = [
    'All Active Leads',
    ...(isCruncher || isSalesHead ? ['Unassigned Leads'] : []),
    'New Leads',
    'Today\'s Follow-up',
    'Pending Follow-up',
    'Upcoming Follow-up',
    'Won',
    'Lost', // feature 47 (was "Disqualified")
    'Nurture',
    'Lead Observer',
    'Customer',
    'Dealer'
  ];

  // Each tab's count (5 Dec 2026): the same server counts as the Sales Dashboard cards, each with its tab's own
  // rule. Under the 'leads' key, so every change on this page (assign, status, disqualify …) refreshes them too.
  const { data: tabCountsData } = useQuery({
    queryKey: ['leads', 'tab-counts'],
    queryFn: () => leadApi.getDashboardStats(),
    staleTime: 30 * 1000,
  });
  const TAB_COUNT_KEY = {
    'All Active Leads': 'total', 'Unassigned Leads': 'unassigned', 'New Leads': 'newLeads',
    "Today's Follow-up": 'todayFollowUp', 'Pending Follow-up': 'pendingFollowUp', 'Upcoming Follow-up': 'upcomingFollowUp',
    'Won': 'won', 'Lost': 'lost', 'Nurture': 'nurture', 'Lead Observer': 'observer', 'Customer': 'customer', 'Dealer': 'dealer',
  };
  const tabCount = (tab) => tabCountsData?.stats?.[TAB_COUNT_KEY[tab]];

  // Fetch assignable users
  const { data: usersData } = useQuery({
    queryKey: ['assignable-users'],
    queryFn: () => leadApi.getUsers(),
  });

  // Fetch dynamic lead settings (stages, sources, business types, document types)
  const { data: adminSettingsData } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => {
      const token = localStorage.getItem('token');
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const res = await fetch(`${apiBase}/admin-settings/`, { headers: { Authorization: `Bearer ${token}` } });
      const d = await res.json();
      return d;
    },
    staleTime: 5 * 60 * 1000,
  });
  const dynStages       = adminSettingsData?.settings?.leadStages?.map(s => s.name) || null;
  const dynSources      = adminSettingsData?.settings?.leadSources?.map(s => s.name) || null;
  // 16 Dec 2026: the Source filter offers the list + every source written on the leads (IVR, Instagram …), merged with
  // case and spaces ignored — the list's spelling wins. The server matches the same way (any case / spaces).
  const { data: sourcesInUseData } = useQuery({ queryKey: ['lead-sources-in-use'], queryFn: () => leadApi.getSourcesInUse(), staleTime: 5 * 60 * 1000 });
  const filterSources = (() => {
    const seen = new Map();
    for (const s of [...(dynSources || ['Direct Visit', 'IndiaMART', 'TradeIndia', 'Website']), ...(sourcesInUseData?.sources || [])]) {
      const k = String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (k && !seen.has(k)) seen.set(k, String(s).trim());
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  })();
  const dynBizTypes     = adminSettingsData?.settings?.businessTypes?.map(b => b.name) || null;
  const dynDocTypes     = adminSettingsData?.settings?.documentTypes?.map(d => d.name) || null;
  const dynRejectReasons = adminSettingsData?.settings?.leadRejectReasons?.map(r => r.label) || null;
  const DISQUALIFY_REASONS = (dynRejectReasons && dynRejectReasons.length) ? dynRejectReasons : DISQUALIFY_REASONS_FALLBACK;
  const discipline = useLeadDiscipline().data; // feature 47
  const RESULT_REASONS = discipline?.reasons?.length ? discipline.reasons : DISQUALIFY_REASONS;
  const salesChecklistConfig = adminSettingsData?.settings?.salesChecklist || [];

const assignableUsers = (usersData?.users || []).filter(
  (user) =>
    user.role === "Sales Head" ||
    user.role === "Sales Employee"
);

  // Add Lead: multiple products can be added to one lead — ProductPlantPicker
  // (self-contained, fetches its own items/plants) appends picks here,
  // joined with ", " into formData.productRequired (still a plain string on
  // the Lead model, so no backend change needed to show/store multiple
  // products).
  const [selectedProducts, setSelectedProducts] = useState([]);
  // Add Lead: Country -> State -> City cascade (country-state-city package).
  // formData.country/state/city keep holding plain names (unchanged Lead
  // schema); these ISO codes are only used locally to look up the next
  // dropdown's options.
  const [countryIso, setCountryIso] = useState('IN');
  const [stateIso, setStateIso] = useState('');

  // Fetch leads
  const { data: leadsData, isLoading, refetch } = useQuery({
    queryKey: ['leads', activeTab, debouncedSearch, limit, sortBy, appliedFilters, page, importFromUrl],
    queryFn: () => leadApi.getAll({
      // Browser test 9 Dec (the user): a search looks through every lead (all tabs), so no tab is sent with it.
      // Feature 65: nor with one import's leads (all of them, whatever their result).
      status: debouncedSearch || importFromUrl ? undefined : activeTab,
      leadImport: importFromUrl || undefined,
      search: debouncedSearch,
      limit,
      sortBy,
      page,
      ...appliedFilters
    }),
    // v5 form: keep the current list on screen while the next one loads
    // (`keepPreviousData: true` is ignored by React Query v5).
    placeholderData: keepPreviousData,
  });

  const leads = leadsData?.leads || [];
  const leadsPagination = leadsData?.pagination || {};

  // Fetch Call Logs for the selected lead
  const { data: callLogsData, isLoading: callLogsLoading } = useQuery({
    queryKey: ['call-logs', selectedLead?._id],
    queryFn: () => leadApi.getCallLogs(selectedLead?._id),
    enabled: !!selectedLead?._id && isRecordingModalOpen
  });

  const callLogs = callLogsData?.callLogs || [];

  // ─── Meeting Query (cached per lead) ─────────────────────────
  const { data: meetingQueryData, isLoading: meetingFetching } = useQuery({
    queryKey: ['meeting', meetingLead?._id],
    queryFn: () => leadApi.getMeeting(meetingLead._id),
    enabled: !!meetingLead?._id && isMeetingModalOpen,
    staleTime: 30 * 1000, // 30s cache — instant on re-open
  });

  // Populate form when meeting data arrives
  useEffect(() => {
    if (!isMeetingModalOpen || !meetingLead) return;
    const m = meetingQueryData?.meeting;
    const defaultAssignedTo = meetingLead.assignedTo?._id || meetingLead.assignedTo || user?._id || '';
    if (m) {
      existingMeetingRef.current = m;
      setMeetingFormData({
        meetingType: m.meetingType || 'Visit',
        meetingDate: m.meetingDate ? indiaDay(m.meetingDate) : '', // 17 Dec: its India day
        startTime: m.startTime || '',
        endTime: m.endTime || '',
        assignedTo: m.assignedTo?._id || m.assignedTo || defaultAssignedTo,
        meetingWith: m.meetingWith || meetingLead.contactPerson || '',
        purpose: m.purpose || 'Sales',
        venue: m.venue || '',
        onlineMeetingUrl: m.onlineMeetingUrl || '',
        remarks: m.remarks || '',
        sendInviteEmail: false
      });
    } else if (!meetingFetching) {
      // Query done, no meeting exists — keep blank form
      existingMeetingRef.current = null;
    }
  }, [meetingQueryData, meetingFetching, isMeetingModalOpen]);

  // ─── Meeting Save/Update Mutation ─────────────────────────────
  const saveMeetingMutation = useMutation({
    mutationFn: ({ leadId, data, isUpdate }) =>
      isUpdate ? leadApi.updateMeeting(leadId, data) : leadApi.scheduleMeeting(leadId, data),
    onSuccess: (_, { leadId, isUpdate }) => {
      toast({ title: 'Success', description: isUpdate ? 'Meeting updated successfully' : 'Meeting scheduled successfully' });
      queryClient.invalidateQueries({ queryKey: ['meeting', meetingLead?._id] });
      queryClient.invalidateQueries({ queryKey: ['lead-meetings', leadId] });
      setIsMeetingModalOpen(false);
    },
    onError: (err) => {
      toast({ title: 'Error', description: err?.message || 'Failed to save meeting', variant: 'destructive' });
    }
  });

  // ─── Meeting Attempts: all meetings of the lead (on-demand only — fetched
  // when the modal opens, so the leads list API carries zero extra load) ────
  const { data: leadMeetingsData, isLoading: leadMeetingsLoading } = useQuery({
    queryKey: ['lead-meetings', meetingAttemptsLead?._id],
    queryFn: () => leadApi.getMeetings(meetingAttemptsLead._id),
    enabled: !!meetingAttemptsLead?._id && isMeetingAttemptsOpen,
    staleTime: 30 * 1000,
  });
  const leadMeetings = leadMeetingsData?.meetings || [];
  const pendingMeeting = leadMeetings.find(m => m.status !== 'Done') || null;
  const doneMeetings = leadMeetings.filter(m => m.status === 'Done');

  // ─── Meeting Attempts: save notes + mark Done ─────────────────
  const completeMeetingMutation = useMutation({
    mutationFn: ({ leadId, meetingId, note }) => leadApi.completeMeeting(leadId, meetingId, note),
    onSuccess: (_, { leadId }) => {
      toast({ title: 'Meeting Done', description: 'Notes saved — you can now schedule the next meeting' });
      setAttemptNote('');
      queryClient.invalidateQueries({ queryKey: ['lead-meetings', leadId] });
      // Pending meeting is gone now — refresh the schedule-meeting modal cache too
      queryClient.invalidateQueries({ queryKey: ['meeting', leadId] });
    },
    onError: (err) => {
      toast({ title: 'Error', description: err?.message || 'Failed to complete meeting', variant: 'destructive' });
    }
  });

  const handleOpenMeetingAttempts = (lead) => {
    setMeetingAttemptsLead(lead);
    setAttemptNote('');
    setIsMeetingAttemptsOpen(true);
  };

  // IndiaMart Sync Mutation
  const syncIndiamartMutation = useMutation({
    mutationFn: leadApi.syncIndiamart,
    onSuccess: (res) => {
      // Synced leads sort newest-first, so they land on page 1 — same reasoning
      // as createLeadMutation below.
      setPage(1);
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast({
        title: "IndiaMart Sync Success",
        description: res.message || "Leads synchronized successfully."
      });
    },
    onError: (error) => {
      const is400 = error?.status === 400 || error?.message?.includes('not configured') || error?.message?.includes('disabled');
      toast({
        title: "IndiaMart Sync Failed",
        description: is400
          ? "IndiaMART API configured nahi hai. Super Admin → API Settings se configure karein."
          : error?.message || "Could not sync leads.",
        variant: "destructive"
      });
    }
  });

  // IVR Sync Mutation — kept for manual sync if needed
  const syncIvrMutation = useMutation({
    mutationFn: leadApi.syncIvr,
    onSuccess: (res) => {
      // Synced leads sort newest-first, so they land on page 1 — same reasoning
      // as createLeadMutation below.
      setPage(1);
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast({
        title: "IVR Sync Success",
        description: res.message || "Leads synchronized successfully."
      });
    },
    onError: (error) => {
      const is400 = error?.status === 400 || error?.message?.includes('not configured') || error?.message?.includes('disabled');
      toast({
        title: "IVR Sync Failed",
        description: is400
          ? "Acefone IVR API configured nahi hai. Super Admin → API Settings se configure karein."
          : error?.message || "Could not sync leads.",
        variant: "destructive"
      });
    }
  });

  // Mutations
  const createLeadMutation = useMutation({
    mutationFn: leadApi.create,
    onSuccess: () => {
      // New leads sort newest-first by default, so they always land on page 1 —
      // jump back there so the just-created lead is actually visible instead of
      // silently refreshing whatever later page the user happened to be on.
      setPage(1);
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast({ title: "Success", description: "Lead created successfully" });
      handleCloseModal();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to create lead",
        variant: "destructive"
      });
    }
  });

  const updateLeadMutation = useMutation({
    mutationFn: ({ id, data }) => leadApi.update(id, data),
    // Optimistic update — card reflects stage/status change instantly,
    // server sync happens in background (rollback on error)
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: ['leads'] });
      const previousQueries = queryClient.getQueriesData({ queryKey: ['leads'] });
      queryClient.setQueriesData({ queryKey: ['leads'] }, (old) => {
        if (!old?.leads) return old;
        return {
          ...old,
          leads: old.leads.map((l) => (l._id === id ? { ...l, ...data } : l))
        };
      });
      return { previousQueries };
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Buyer details updated successfully" });
      setIsEditBuyerModalOpen(false);
    },
    onError: (error, _variables, context) => {
      // Rollback optimistic update
      if (context?.previousQueries) {
        context.previousQueries.forEach(([key, data]) => {
          queryClient.setQueryData(key, data);
        });
      }
      toast({
        title: "Error",
        description: error?.message || "Failed to update details",
        variant: "destructive"
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    }
  });

  const markAsWonMutation = useMutation({
    mutationFn: ({ id, salesChecklist }) => leadApi.markAsWon(id, salesChecklist),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast({ title: "Success", description: "Lead converted to Customer and Order created successfully!" });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to mark lead as won",
        variant: "destructive"
      });
    }
  });

  const base64ToFile = (base64String, filename, mimeType) => {
    try {
      const base64Parts = base64String.split(',');
      const base64Data = base64Parts.length > 1 ? base64Parts[1] : base64Parts[0];
      const byteString = atob(base64Data);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([ab], { type: mimeType });
      return new File([blob], filename, { type: mimeType });
    } catch (e) {
      console.error("base64ToFile conversion error:", e);
      return null;
    }
  };

  const requestPaymentCheckMutation = useMutation({
    mutationFn: (id) => leadApi.requestPaymentCheck(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast({ title: "Success", description: "Payment check requested successfully" });
      setIsGoToAccountModalOpen(false);
      setGoToAccountLead(null);
      setGoToAccountFiles({ po: null, paymentProof: null, quotation: null });
      setGoToAccountPayment(EMPTY_GO_TO_ACCOUNT_PAYMENT);
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to request payment check",
        variant: "destructive"
      });
    }
  });

  // Go to Account Modal States
  const [isGoToAccountModalOpen, setIsGoToAccountModalOpen] = useState(false);
  const [goToAccountLead, setGoToAccountLead] = useState(null);
  const [goToAccountFiles, setGoToAccountFiles] = useState({ po: null, paymentProof: null, quotation: null });
  const [isLoadingQuotation, setIsLoadingQuotation] = useState(false);
  // Payment details Sales now submits alongside the documents — merged in
  // from what used to be Accounts' separate "Add Payment" step; Accounts only
  // verifies this from here on (see updatePaymentCheckStatus).
  const EMPTY_GO_TO_ACCOUNT_PAYMENT = {
    amount: '',
    paymentDate: todayIndia(), // 17 Dec: India's today (the UTC date was yesterday before 05:30)
    paymentMethod: 'Bank Transfer',
    bankAccount: '',
    transactionId: '',
    remarks: ''
  };
  const [goToAccountPayment, setGoToAccountPayment] = useState(EMPTY_GO_TO_ACCOUNT_PAYMENT);

  // Bank accounts for the Bank Account picker — informative only for Sales
  // (getBankAccounts strips the balance for non-Accounts roles server-side).
  const { data: goToAccountBankData } = useQuery({
    queryKey: ['bank-accounts-for-payment-request'],
    queryFn: () => apiRequest('GET', '/api/lead-payments/bank-accounts'),
    enabled: isGoToAccountModalOpen,
  });
  const goToAccountBankAccounts = goToAccountBankData?.bankAccounts || [];

  const handleOpenGoToAccountModal = async (lead) => {
    setGoToAccountLead(lead);
    setGoToAccountFiles({ po: null, paymentProof: null, quotation: null });
    setGoToAccountPayment(EMPTY_GO_TO_ACCOUNT_PAYMENT);
    setIsGoToAccountModalOpen(true);

    if (lead.hasQuotation) {
      setIsLoadingQuotation(true);
      try {
        const res = await leadApi.getQuotation(lead._id);
        if (res && res.success && res.quotation) {
          const file = base64ToFile(res.quotation, `Quotation_${res.leadCode || 'document'}.pdf`, 'application/pdf');
          if (file) {
            setGoToAccountFiles(prev => ({ ...prev, quotation: file }));
          }
        }
      } catch (e) {
        console.error("Error auto-loading quotation PDF:", e);
      } finally {
        setIsLoadingQuotation(false);
      }
    }
  };

  const uploadLeadDocsMutation = useMutation({
    mutationFn: ({ id, files, payment }) => leadApi.uploadLeadDocuments(id, files, payment),
    onSuccess: (_, { id }) => {
      // After docs uploaded, request payment check
      requestPaymentCheckMutation.mutate(id);
    },
    onError: (error) => {
      toast({
        title: "Upload Error",
        description: error?.message || "Failed to upload documents",
        variant: "destructive"
      });
    }
  });

  // Mutation for adding a single document in Manage Document List modal
  const addDocumentMutation = useMutation({
    mutationFn: ({ id, docType, file }) => leadApi.addLeadDocument(id, docType, file),
    onSuccess: (data) => {
      // Update selectedLead state with new documents list so UI refreshes immediately
      setSelectedLead(prev => ({ ...prev, documents: data.documents }));
      // Also invalidate leads query so the data is fresh on next open
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      setDocType('');
      setDocFile(null);
      toast({ title: 'Success', description: 'Document uploaded successfully' });
    },
    onError: (error) => {
      toast({
        title: 'Upload Error',
        description: error?.message || 'Failed to upload document',
        variant: 'destructive'
      });
    }
  });

  const handleGoToAccountSubmit = () => {
    if (!goToAccountLead) return;
    if (!goToAccountFiles.quotation) {
      toast({ title: "Required", description: "Please upload Quotation before requesting payment check.", variant: "destructive" });
      return;
    }
    if (!goToAccountPayment.amount || parseFloat(goToAccountPayment.amount) <= 0) {
      toast({ title: "Required", description: "Please enter the payment amount.", variant: "destructive" });
      return;
    }
    if (!goToAccountPayment.paymentDate) {
      toast({ title: "Required", description: "Please select the payment date.", variant: "destructive" });
      return;
    }
    const isCash = goToAccountPayment.paymentMethod === 'Cash';
    if (!isCash && !goToAccountPayment.bankAccount) {
      toast({ title: "Required", description: "Please select the bank account the payment was received into.", variant: "destructive" });
      return;
    }
    const txnNotRequired = ['Cash', 'Cheque'];
    if (!txnNotRequired.includes(goToAccountPayment.paymentMethod) && !goToAccountPayment.transactionId.trim()) {
      toast({ title: "Required", description: `Transaction ID is required for ${goToAccountPayment.paymentMethod} payments.`, variant: "destructive" });
      return;
    }
    // Payment Proof is required unless the payment method is Cash.
    if (!isCash && !goToAccountFiles.paymentProof) {
      toast({ title: "Required", description: "Please upload Payment Proof / Screenshot before requesting payment check.", variant: "destructive" });
      return;
    }
    // PO is optional — upload docs + payment details, then trigger payment check request
    uploadLeadDocsMutation.mutate({
      id: goToAccountLead._id,
      files: goToAccountFiles,
      payment: { ...goToAccountPayment, amount: parseFloat(goToAccountPayment.amount) }
    });
  };

  // Edit: did a head / Cruncher change the owner, and from somebody (then a reason is needed)?
  const editMovesLead = canMoveLead && !!formData.assignedTo && formData.assignedTo !== formData.ownerBefore;
  const editNeedsReason = editMovesLead && !!formData.ownerBefore && !passesOn(formData.ownerBefore);
  const handleEditBuyerClick = (lead) => {
    setEditingLeadId(lead._id);
    setFormData({
      ...formData,
      email: lead.email || '',
      mobile: realMobile(lead.mobile), // F2: a made-up number shows as empty (saving empties it)
      contactPerson: lead.contactPerson || '',
      companyName: lead.companyName || '',
      country: lead.country || 'India',
      state: lead.state || '',
      city: lead.city || '',
      designation: lead.designation || '',
      alternateMobile: lead.alternateMobile || '',
      address: lead.address || '',
      pincode: lead.pincode || '',
      website: lead.website || '',
      gstNumber: lead.gstNumber || '',
      pan: lead.pan || '',
      customerType: lead.customerType || '',
      productRequired: lead.productRequired || '',
      source: lead.source || 'Direct Visit',
      // Feature 52: the lead date as an India day, for the heads' correction.
      leadDateDay: lead.leadDate ? new Date(new Date(lead.leadDate).getTime() + 19800000).toISOString().slice(0, 10) : '',
      // The lead's own owner, or nobody (it used to fall back to the person editing, who then got the lead on Save).
      assignedTo: lead.assignedTo?._id || lead.assignedTo || '',
      ownerBefore: lead.assignedTo?._id || lead.assignedTo || '',
      ownerName: lead.assignedTo?.fullName || '',
      assignReason: ''
    });
    setIsEditBuyerModalOpen(true);
  };

  const handleEditReqClick = (lead) => {
    setEditingLeadId(lead._id);
    setReqFormData({
      productRequired: lead.productRequired || '',
      describeRequirements: lead.describeRequirements || ''
    });
    // productRequired is still just a ", "-joined string on the Lead —
    // split it back into a plain array for ProductPlantPicker's own
    // selected/onChange contract.
    setEditSelectedProducts(picksFromLead(lead)); // feature 68: picks by id, an old lead's text as text chips
    setIsEditReqModalOpen(true);
  };

  const handleOpenAddModal = () => {
    setIsAddModalOpen(true);
    setStep(1);
  };

  const handleCloseModal = () => {
    setIsAddModalOpen(false);
    setStep(1);
    setFormData({
      email: '',
      mobile: '',
      productRequired: '',
      source: 'Direct Visit',
      describeRequirements: '',
      contactPerson: '',
      companyName: '',
      country: 'India',
      assignedTo: '',
      state: '',
      city: '',
      enquiryDate: todayIndia(), // 17 Dec: India's today (the UTC date was yesterday before 05:30)
      nextFollowUpDate: todayIndia(), // feature 72: India's today (the UTC date was yesterday before 05:30)
      designation: '',
      alternateMobile: '',
      phone: { areaCode: '+91', number: '' },
      alternatePhone: { areaCode: '+91', number: '' },
      alternateEmail: '',
      address: '',
      pincode: '',
      customerType: '',
      gstNumber: '',
      pan: '',
      iec: '',
      tan: '',
      cin: '',
      website: '',
      profile: '',
      reference: ''
    });
    setSelectedProducts([]);
    setCountryIso('IN');
    setStateIso('');
    setExistingLead(null);
  };

  // ─── Validation Helpers ────────────────────────────────────────
  const isValidEmail = (email) => {
    if (!email) return true; // optional unless mobile also empty
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  };

  const isValidMobile = (mobile) => {
    if (!mobile) return true; // optional unless email also empty
    return /^[0-9]{10}$/.test(mobile.trim());
  };

  const isTextOnly = (value) => {
    return /^[a-zA-Z\s\-'.(),&]*$/.test(value);
  };

  const isNumbersOnly = (value) => {
    return /^[0-9]*$/.test(value);
  };

  const handleInitialCheck = async () => {
    if (!formData.mobile) {
      toast({ title: "Required", description: "Mobile number enter karein", variant: "destructive" });
      return;
    }
    if (!isValidMobile(formData.mobile)) {
      toast({ title: "Invalid Mobile", description: "Mobile number sirf 10 digits ka hona chahiye (sirf numbers)", variant: "destructive" });
      return;
    }
    if (formData.email && !isValidEmail(formData.email)) {
      toast({ title: "Invalid Email", description: "Sahi email format enter karein (e.g. user@example.com)", variant: "destructive" });
      return;
    }

    try {
      const response = await leadApi.checkExisting({
        email: formData.email,
        mobile: formData.mobile
      });

      if (response.exists) {
        // Feature 51: a returning buyer is a warning, not a block (rule 1: a new enquiry gets its own lead, linked).
        setExistingLead(response);
      } else {
        setStep(2);
      }
    } catch (error) {
      toast({ title: "Error", description: "Failed to check lead", variant: "destructive" });
    }
  };

  const handleNextStep = () => {
    if (step === 2) {
      // Required fields check
      if (!formData.productRequired) {
        toast({ title: "Required", description: "Product / Service Required field fill karein", variant: "destructive" });
        return;
      }
      if (!formData.contactPerson) {
        toast({ title: "Required", description: "Contact Person fill karein", variant: "destructive" });
        return;
      }
      if (!formData.companyName) {
        toast({ title: "Required", description: "Company Name fill karein", variant: "destructive" });
        return;
      }
      if (!formData.assignedTo) {
        toast({ title: "Required", description: "Assign To field select karein", variant: "destructive" });
        return;
      }
      if (!formData.enquiryDate) {
        toast({ title: "Required", description: "Enquiry Received Date fill karein", variant: "destructive" });
        return;
      }
      if (!formData.nextFollowUpDate) {
        toast({ title: "Required", description: "Next Follow Up Date fill karein", variant: "destructive" });
        return;
      }
      // Text-only fields
      if (formData.contactPerson && !isTextOnly(formData.contactPerson)) {
        toast({ title: "Invalid Input", description: "Contact Person mein sirf text enter karein (numbers allowed nahi)", variant: "destructive" });
        return;
      }
      if (formData.state && !/^[a-zA-Z\s\-'.]*$/.test(formData.state)) {
        toast({ title: "Invalid Input", description: "State mein sirf text enter karein", variant: "destructive" });
        return;
      }
      if (formData.city && !/^[a-zA-Z\s\-'.]*$/.test(formData.city)) {
        toast({ title: "Invalid Input", description: "City mein sirf text enter karein", variant: "destructive" });
        return;
      }
      setStep(3);
    }
  };

  const handlePrevStep = () => {
    setStep(prev => prev - 1);
  };

  const handleSubmit = () => {
    // Step 3 final submit validation
    if (!formData.productRequired) {
      toast({ title: "Required", description: "Product / Service Required field fill karein", variant: "destructive" });
      return;
    }
    if (!formData.contactPerson) {
      toast({ title: "Required", description: "Contact Person fill karein", variant: "destructive" });
      return;
    }
    if (!formData.companyName) {
      toast({ title: "Required", description: "Company Name fill karein", variant: "destructive" });
      return;
    }
    // Text-only fields validation
    if (formData.contactPerson && !isTextOnly(formData.contactPerson)) {
      toast({ title: "Invalid Input", description: "Contact Person mein sirf text enter karein", variant: "destructive" });
      return;
    }
    if (formData.designation && !isTextOnly(formData.designation)) {
      toast({ title: "Invalid Input", description: "Designation mein sirf text enter karein", variant: "destructive" });
      return;
    }
    if (formData.state && !/^[a-zA-Z\s\-'.]*$/.test(formData.state)) {
      toast({ title: "Invalid Input", description: "State mein sirf text enter karein", variant: "destructive" });
      return;
    }
    if (formData.city && !/^[a-zA-Z\s\-'.]*$/.test(formData.city)) {
      toast({ title: "Invalid Input", description: "City mein sirf text enter karein", variant: "destructive" });
      return;
    }
    // Alternate mobile validation
    if (formData.alternateMobile && !isValidMobile(formData.alternateMobile)) {
      toast({ title: "Invalid Alternate Mobile", description: "Alternate Mobile sirf 10 digits ka hona chahiye", variant: "destructive" });
      return;
    }
    // Alternate email validation
    if (formData.alternateEmail && !isValidEmail(formData.alternateEmail)) {
      toast({ title: "Invalid Alternate Email", description: "Sahi alternate email format enter karein", variant: "destructive" });
      return;
    }
    // Pincode validation — max 6 digits, numbers only
    if (formData.pincode && !/^[0-9]{1,6}$/.test(formData.pincode)) {
      toast({ title: "Invalid Pincode", description: "Pincode mein sirf numbers enter karein (max 6 digits)", variant: "destructive" });
      return;
    }
    // GST format
    if (formData.gstNumber && !/^[0-9A-Z]{15}$/.test(formData.gstNumber.toUpperCase())) {
      toast({ title: "Invalid GST", description: "GST Number 15 characters ka hona chahiye (alphanumeric)", variant: "destructive" });
      return;
    }
    // PAN format
    if (formData.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(formData.pan.toUpperCase())) {
      toast({ title: "Invalid PAN", description: "PAN format sahi nahi hai (e.g. ABCDE1234F)", variant: "destructive" });
      return;
    }
    // Website validation
    if (formData.website && !/^(https?:\/\/)?([\w\-]+\.)+[\w]{2,}(\/.*)?$/.test(formData.website)) {
      toast({ title: "Invalid Website", description: "Website ka sahi URL enter karein (e.g. https://www.example.com)", variant: "destructive" });
      return;
    }
    // Profile text only
    if (formData.profile && !isTextOnly(formData.profile)) {
      toast({ title: "Invalid Input", description: "Profile mein sirf text enter karein", variant: "destructive" });
      return;
    }
    createLeadMutation.mutate(formData);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    // ─── Live Input Restrictions ────────────────────────────────
    // Mobile fields: sirf numbers, max 10 digits
    if (name === 'mobile') {
      if (!/^[0-9]*$/.test(value)) return; // only digits
      if (value.length > 10) return;       // max 10
    }
    if (name === 'alternateMobile') {
      if (!/^[0-9]*$/.test(value)) return;
      if (value.length > 10) return;
    }
    // Pincode: sirf numbers, max 6
    if (name === 'pincode') {
      if (!/^[0-9]*$/.test(value)) return;
      if (value.length > 6) return;
    }
    // Text-only fields: no numbers allowed
    if (['contactPerson', 'state', 'city', 'designation', 'profile'].includes(name)) {
      if (value !== '' && !/^[a-zA-Z\s\-'.,()&]*$/.test(value)) return;
    }
    // GST: alphanumeric uppercase, max 15
    if (name === 'gstNumber') {
      if (!/^[0-9a-zA-Z]*$/.test(value)) return;
      if (value.length > 15) return;
    }
    // PAN: alphanumeric uppercase, max 10
    if (name === 'pan') {
      if (!/^[0-9a-zA-Z]*$/.test(value)) return;
      if (value.length > 10) return;
    }
    // TAN: alphanumeric, max 10
    if (name === 'tan') {
      if (!/^[0-9a-zA-Z]*$/.test(value)) return;
      if (value.length > 10) return;
    }
    // IEC: alphanumeric, max 10
    if (name === 'iec') {
      if (!/^[0-9a-zA-Z]*$/.test(value)) return;
      if (value.length > 10) return;
    }
    // CIN/LLPIN: alphanumeric, max 21
    if (name === 'cin') {
      if (!/^[0-9a-zA-Z]*$/.test(value)) return;
      if (value.length > 21) return;
    }
    // ─────────────────────────────────────────────────────────────

    if (name.includes('.')) {
      const [parent, child] = name.split('.');
      setFormData(prev => ({
        ...prev,
        [parent]: { ...prev[parent], [child]: value }
      }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleFilterChange = (name, value) => {
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  const applyFilters = () => {
    setAppliedFilters(filters);
    setIsFilterDialogOpen(false);
  };

  const resetFilters = () => {
    const emptyFilters = {
      state: '',
      city: '',
      source: '',
      customerType: '',
      leadStatus: '',
      aiLabel: '', // feature 77
      enquiryDateFrom: '',
      enquiryDateTo: '',
      nextFollowUpDateFrom: '',
      nextFollowUpDateTo: '',
      assignedTo: ''
    };
    setFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setFilterStateIso('');
    setIsFilterDialogOpen(false);
  };

  return (
    <div className="container mx-auto px-4 py-6 bg-gray-50 min-h-screen">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
        <h1 className="text-2xl font-bold text-gray-800">Manage Leads</h1>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search by name, mobile, email, lead code..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="pl-9 w-64 h-9"
              name="leads-list-search"
              autoComplete="off"
            />
          </div>

          <Button
            variant="outline"
            size="sm" 
            className={cn(
              "bg-white border-blue-200 text-blue-600 hover:bg-blue-50",
              Object.values(appliedFilters).some(v => v) && "bg-blue-50 border-blue-400"
            )}
            onClick={() => setIsFilterDialogOpen(true)}
          >
            <Filter className="h-4 w-4 mr-2" />
            Filters {Object.values(appliedFilters).filter(v => v).length > 0 && `(${Object.values(appliedFilters).filter(v => v).length})`}
          </Button>

          {canAddLead && (
            <Button size="sm" className="bg-blue-600 hover:bg-blue-700" onClick={handleOpenAddModal}>
              <Plus className="h-4 w-4 mr-2" />
              Add Leads
            </Button>
          )}

          <Button
            size="sm"
            variant="outline"
            className="bg-white border-indigo-200 text-indigo-600 hover:bg-indigo-50"
            onClick={() => setIsEstimatorOpen(true)}
          >
            <CalendarClock className="h-4 w-4 mr-2" />
            Estimate Delivery Date
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100 font-medium"
            onClick={() => syncIndiamartMutation.mutate()}
            disabled={syncIndiamartMutation.isPending}
          >
            <RefreshCw className={cn("h-4 w-4 mr-2", syncIndiamartMutation.isPending && "animate-spin")} />
            Sync IndiaMart
          </Button>

          {isSalesHead && (
            <Button
              variant="outline"
              size="sm"
              className="bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
              onClick={() => setIsLeadSettingsOpen(true)}
              title="Propose changes to Lead settings (Stage / Source / Business Type / Document Type / Reject Reason / Sales Checklist) and Quotation settings (Terms & Conditions / Additional Charges / Notes / Number Setting) — a Company Admin must approve before they go live"
            >
              <Settings className="h-4 w-4 mr-2" />
              Settings
            </Button>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <span className="text-sm text-gray-500">Show Result</span>
            <Select value={limit} onValueChange={setLimit}>
              <SelectTrigger className="w-20 h-9">
                <SelectValue placeholder="20" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="20">20</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>

            <span className="text-sm text-gray-500">Sort by</span>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-32 h-9">
                <SelectValue placeholder="Select One" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date">Newest</SelectItem>
                <SelectItem value="value">Value</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Feature 49: the Sales Head's auto-assign setting (the button shows only for those who may change it) */}
      {isSalesHead && <div className="flex justify-end gap-2 mb-2">{user?.role === 'Sales Head' && <Button variant="outline" size="sm" onClick={() => setLocation('/sales/lead-import')}>Import leads</Button>}{user?.role === 'Sales Head' && <FailedLeadsButton />}<AutoAssignButton role={user?.role} /></div>}
      {importFromUrl && <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">Showing one import's leads (all of them).<button type="button" className="font-medium underline" onClick={() => setLocation('/sales/leads')}>Show all leads</button></div>}
      {isSalesHead && <TeamFollowups />}

      {/* Tabs Section */}
      <div className="bg-white rounded-lg p-4 shadow-sm border border-gray-100 mb-6">
        {/* Browser test 9 Dec: while a search is typed, no tab is selected (the search covers every tab); clicking a
            tab clears the search and returns to it. */}
        {debouncedSearch && (
          <div className="mb-3 flex items-center gap-2 rounded-md bg-blue-50 px-3 py-1.5 text-xs text-blue-800">
            <span>Searching all leads (every tab) for "<b>{debouncedSearch}</b>". Each card shows whether the lead is Open, Lost, Won or Nurture.</span>
            <button type="button" className="ml-auto font-semibold hover:underline" onClick={() => setSearchTerm('')}>Clear search</button>
          </div>
        )}
        <div className="flex flex-wrap gap-4 items-center">
          {tabs.map((tab) => (
            <div
              key={tab}
              className="flex items-center gap-2 cursor-pointer"
              onClick={() => { setActiveTab(tab); if (searchTerm) setSearchTerm(''); }}
            >
              <div className={cn(
                "w-4 h-4 rounded-full border-2 flex items-center justify-center",
                activeTab === tab && !debouncedSearch ? "border-blue-600" : "border-gray-300"
              )}>
                {activeTab === tab && !debouncedSearch && <div className="w-2 h-2 rounded-full bg-blue-600" />}
              </div>
              <span className={cn(
                "text-sm font-medium",
                activeTab === tab && !debouncedSearch ? "text-blue-600" : "text-gray-600"
              )}>
                {tab}
              </span>
              {tabCount(tab) != null && (
                <span className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none",
                  activeTab === tab ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"
                )}>
                  {Number(tabCount(tab)).toLocaleString('en-IN')}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Leads List Section */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : leads.length === 0 ? (
          <div className="bg-white rounded-lg p-12 text-center shadow-sm border border-gray-100">
            <Target className="h-16 w-16 mx-auto text-gray-300 mb-4" />
            <h3 className="text-xl font-medium text-gray-600">No Leads Found</h3>
            <p className="text-gray-400 mt-2">Start adding leads to manage your sales pipeline.</p>
            {canAddLead && (
              <Button className="mt-4 bg-blue-600 hover:bg-blue-700" onClick={handleOpenAddModal}>
                <Plus className="h-4 w-4 mr-2" />
                Add First Lead
              </Button>
            )}
          </div>
        ) : (
          leads.map((lead) => (
    
            <Card key={lead._id} className="shadow-sm border-gray-100 hover:border-blue-200 transition-colors">
              <CardContent className="p-0">
                {/* Main Card Content */}
                <div className="flex flex-col lg:flex-row p-4 gap-6">
                  {/* Left Section - Core Details */}
                  <div className="flex-1 flex flex-col">
                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm mb-4">
                      <div className="flex flex-col">
                        <span className="text-gray-500 text-xs">Lead ID</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-semibold text-blue-600">#{lead.leadCode}</span>
                          <RepeatBadge lead={lead} onShow={(code) => setSearchTerm(code)} />
                          <AiLabelChip lead={lead} />
                        </div>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-gray-500 text-xs">Lead Date</span>
                        <span className="text-gray-700">{new Date(lead.leadDate).toLocaleString()}</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-gray-500 text-xs flex items-center gap-1">
                          Closure Date
                          <Pencil
                            className="h-3 w-3 cursor-pointer text-blue-500 hover:text-blue-700 transition-colors"
                            onClick={() => handleOpenClosureDealModal(lead)}
                          />
                        </span>
                        <span className="text-gray-700">{lead.closureDate ? new Date(lead.closureDate).toLocaleDateString() : 'N/A'}</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-gray-500 text-xs flex items-center gap-1">
                          Deal Value
                          <Pencil
                            className="h-3 w-3 cursor-pointer text-blue-500 hover:text-blue-700 transition-colors"
                            onClick={() => handleOpenClosureDealModal(lead)}
                          />
                        </span>
                        <span className="text-gray-700">{lead.dealValue ? `₹${lead.dealValue}` : 'N/A'}</span>
                      </div>
                      {/* Delivery estimate (2026-11-18): the saved date to commit, and Estimate for this lead. */}
                      <div className="flex flex-col">
                        <span className="text-gray-500 text-xs flex items-center gap-1">
                          Delivery
                          <CalendarClock className="h-3 w-3 cursor-pointer text-blue-500 hover:text-blue-700 transition-colors" onClick={() => setEstimateLead(lead)} />
                        </span>
                        {lead.deliveryEstimate?.commit ? (
                          <span className="text-gray-700" title={`Likely ${lead.deliveryEstimate.likely}; delivered by ${lead.deliveryEstimate.deliveredBy}; estimated ${new Date(lead.deliveryEstimate.at).toLocaleDateString()} by ${lead.deliveryEstimate.byName || ''}`}>
                            {new Date(`${lead.deliveryEstimate.commit}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}
                          </span>
                        ) : (
                          <button type="button" className="text-blue-600 text-[11px] text-left hover:underline" onClick={() => setEstimateLead(lead)}>Estimate</button>
                        )}
                      </div>
                      <div className="flex flex-col">
                        <span className="text-gray-500 text-xs">Quotation</span>
                        <div className="flex items-center h-5">
                          {lead.hasQuotation ? (
                            <>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 px-1.5 text-blue-600 hover:bg-blue-50 text-[10px] -ml-2"
                              onClick={async () => {
                                // Open window FIRST (must be synchronous during click event)
                                // so the browser doesn't block it as a popup
                                const win = window.open('', '_blank');
                                if (!win) {
                                  toast({ title: "Popup Blocked", description: "Please allow popups for this site and try again.", variant: "destructive" });
                                  return;
                                }
                                win.document.write(`<!DOCTYPE html><html><head><title>Loading Quotation...</title><style>body{display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;color:#555;background:#f9f9f9;}</style></head><body><p>⏳ Loading quotation, please wait...</p></body></html>`);
                                try {
                                  const token = localStorage.getItem('token');
                                  const res = await fetch(`/api/leads/${lead._id}/quotation`, {
                                    headers: { 'Authorization': `Bearer ${token}` }
                                  });
                                  if (!res.ok) throw new Error(`Server error: ${res.status}`);
                                  const data = await res.json();
                                  let base64String = data.quotation;
                                  if (!base64String) throw new Error('No quotation data returned');
                                  // Ensure it has the proper data URI prefix
                                  if (!base64String.startsWith('data:')) {
                                    base64String = `data:application/pdf;base64,${base64String}`;
                                  }
                                  win.document.open();
                                  win.document.write(`<!DOCTYPE html><html><head><title>Quotation - ${lead.leadCode}</title><style>*{margin:0;padding:0;box-sizing:border-box}body,html{height:100%;overflow:hidden}</style></head><body><iframe src="${base64String}" frameborder="0" style="width:100%;height:100vh;border:none;display:block;"></iframe></body></html>`);
                                  win.document.close();
                                } catch (error) {
                                  console.error("Failed to load quotation", error);
                                  win.document.open();
                                  win.document.write(`<!DOCTYPE html><html><body style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;color:red;"><p>❌ Failed to load quotation. Please close this tab and try again.</p></body></html>`);
                                  win.document.close();
                                  toast({ title: "Error", description: "Failed to load quotation. Please try again.", variant: "destructive" });
                                }
                              }}
                            >
                              <Eye className="w-3 h-3 mr-0.5" /> View
                              {lead.quotationCount > 0 && (
                                <span className="ml-1 inline-flex items-center justify-center h-3.5 min-w-[14px] px-1 rounded-full bg-blue-600 text-white text-[9px] font-bold">
                                  {lead.quotationCount}
                                </span>
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-5 w-5 p-0 shrink-0 text-gray-400 hover:text-blue-600 hover:bg-blue-50"
                              title="View all quotations sent for this lead"
                              onClick={() => setQuotationHistoryLead(lead)}
                            >
                              <History className="w-2.5 h-2.5" />
                            </Button>
                            </>
                          ) : (
                            <span className="text-gray-400 text-xs font-medium">N/A</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <LeadResultLine lead={lead} reasons={RESULT_REASONS} />
                    <LeadAdLine lead={lead} />{/* 26 Dec 2026: the ad the AI Bot sent with it */}
                    <LeadCampaignLine lead={lead} role={user?.role} />
                    {/* Action Icons Row */}
                    <div className="flex items-center gap-4 mt-2 mb-3 px-1 border-b border-gray-100 pb-2">
                      {/* Star Button - Active when status has been changed */}
                      <button 
                        onClick={() => handleOpenStatusModal(lead)} 
                        className={cn(
                          "transition-colors",
                          (lead.status === 'Star Lead' || lead.status === 'Hot') 
                            ? "text-yellow-500 animate-none" 
                            : lead.status && lead.status !== 'New' 
                              ? "text-yellow-400 hover:text-yellow-500" 
                              : "text-gray-400 hover:text-yellow-500 animate-pulse"
                        )}
                        title="Change Status"
                      >
                        <Star className={cn(
                          "h-5 w-5", 
                          (lead.status === 'Star Lead' || lead.status === 'Hot') 
                            ? "fill-yellow-500 text-yellow-500" 
                            : lead.status && lead.status !== 'New'
                              ? "fill-yellow-400 text-yellow-400"
                              : "text-gray-400"
                        )} />
                      </button>
                      
                      {/* Thumbs Up Button - Active when stage/status has been set */}
                      <button 
                        onClick={() => handleOpenStageModal(lead)} 
                        className={cn(
                          "transition-colors",
                          lead.stage && STAGES.includes(lead.stage)
                            ? "text-green-600 hover:text-green-700"
                            : "text-gray-400 hover:text-green-600"
                        )}
                        title="Change Stage"
                      >
                        <ThumbsUp className={cn(
                          "h-5 w-5",
                          lead.stage && STAGES.includes(lead.stage)
                            ? "fill-green-600 text-green-600"
                            : "text-gray-400"
                        )} />
                      </button>
                      
                      {/* Thumbs Down Button - Active when lead is disqualified */}
                      <button 
                        onClick={() => handleOpenDisqualifyModal(lead)} 
                        className={cn(
                          "transition-colors",
                          resultOf(lead, RESULT_REASONS) === 'Lost'
                            ? "text-red-600 hover:text-red-700"
                            : "text-gray-400 hover:text-red-600"
                        )}
                        title="Mark as Lost / Nurture / Reopen"
                      >
                        <ThumbsDown className={cn(
                          "h-5 w-5",
                          resultOf(lead, RESULT_REASONS) === 'Lost'
                            ? "fill-red-600 text-red-600"
                            : "text-gray-400"
                        )} />
                      </button>
                      {/* Feature 47: qualification fields */}
                      <button onClick={() => setQualLead(lead)} className={cn("transition-colors", (lead.qualification?.capacity || lead.capacity) ? "text-blue-600" : "text-gray-400 hover:text-blue-600")} title="Qualification: capacity, timeline, budget …">
                        <ClipboardCheck className="h-5 w-5" />
                      </button>
                      
                      {/* Notes Button with green badge */}
                      <button 
                        onClick={() => handleOpenNotesModal(lead)} 
                        className={cn(
                          "relative transition-colors",
                          lead.notes?.length > 0
                            ? "text-blue-500 hover:text-blue-600"
                            : "text-gray-400 hover:text-blue-500"
                        )}
                        title="Notes"
                      >
                        <MessageSquare className="h-5 w-5" />
                        {lead.notes?.length > 0 && (
                          <span className="absolute -top-2 -right-2 bg-green-500 text-white rounded-full text-[10px] min-w-[18px] h-[18px] flex items-center justify-center font-bold shadow-md border-2 border-white">
                            {lead.notes.length}
                          </span>
                        )}
                      </button>
                      
                      {/* Message Button (unclickable) */}
                      <button disabled className="text-gray-200 cursor-not-allowed" title="Message (Disabled)">
                        <Mail className="h-5 w-5" />
                      </button>
                      
                      {/* Feature 60 slice 3: the library's material for this lead */}
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs bg-amber-50 text-amber-800 border-amber-100 hover:bg-amber-100 rounded-md flex items-center"
                        onClick={() => setMaterialLead(lead)}
                        title="Send brochures, photos, videos and the company's files to this buyer"
                      >
                        <FileText className="h-3.5 w-3.5 mr-1" />
                        Material
                      </Button>

                      {/* Lead History Button */}
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="h-7 px-2.5 text-xs bg-blue-50 text-blue-700 border-blue-100 hover:bg-blue-100 rounded-md flex items-center"
                        onClick={() => handleOpenHistoryModal(lead)}
                      >
                        <History className="h-3.5 w-3.5 mr-1" />
                        Lead History
                      </Button>
                    </div>

                    <div className="mb-4">
                      <h3 className="text-blue-600 font-bold text-lg flex items-center">
                        {lead.productRequired}
                        {canEditLead && (
                          <Edit
                            className="h-4 w-4 ml-2 cursor-pointer text-gray-400 hover:text-blue-600"
                            onClick={() => handleEditReqClick(lead)}
                          />
                        )}
                      </h3>
                      <p className="text-sm text-gray-600 mt-1">
                        <span className="font-bold">Product Required:</span> {lead.productRequired}
                      </p>
                      {/* The requirement (hover / click for all of it) + the website form's details (5 Dec 2026) */}
                      <LeadRequirement lead={lead} />
                    </div>
                  </div>

                  {/* Right Section - Contact & Icons */}
                  <div className="lg:w-72 border-t lg:border-t-0 lg:border-l border-gray-100 pt-4 lg:pt-0 lg:pl-6 flex flex-col">
                    <div className="relative">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-sm font-bold text-gray-800">From: {lead.contactPerson}</p>
                          <p className="text-xs text-gray-500 mt-1">Mobile: {realMobile(lead.mobile) || <span className="italic text-gray-400">{NO_NUMBER}</span>}</p>
                          <p className="text-xs text-gray-500">Email: {lead.email}</p>
                          <p className="text-xs text-gray-500">Location: {[lead.city, lead.state, lead.country].map(v => String(v || '').trim()).filter(Boolean).join(', ') || 'N/A'}</p>
                          <p className="text-xs text-gray-500">Buyer Type: {lead.customerType || 'N/A'}</p>
                        </div>
                        {canEditLead && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 px-2 text-xs bg-red-50 text-red-600 border-red-100"
                            onClick={() => handleEditBuyerClick(lead)}
                          >
                            Edit <ChevronRight className="h-3 w-3 ml-1" />
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-1 mt-2">
                      <Button 
                        variant="outline" 
                        size="icon" 
                        className="h-8 w-8 text-blue-600"
                        title="Company Details"
                        onClick={() => {
                          setSelectedLead(lead);
                          setIsCompanyModalOpen(true);
                        }}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="outline" 
                        size="icon" 
                        className="h-8 w-8 text-blue-600"
                        title="Documents"
                        onClick={() => {
                          setSelectedLead(lead);
                          setIsDocumentModalOpen(true);
                        }}
                      >
                        <FileText className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="outline" 
                        size="icon" 
                        className="h-8 w-8 text-blue-600"
                        title="Add Contact"
                        onClick={() => {
                          setSelectedLead(lead);
                          setIsAddContactModalOpen(true);
                        }}
                      >
                        <Users className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="outline" 
                        size="icon" 
                        className="h-8 w-8 text-blue-600"
                        title="Buyer Type"
                        onClick={() => {
                          setSelectedLead(lead);
                          setIsBuyerTypeModalOpen(true);
                        }}
                      >
                        <Briefcase className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="outline" 
                        size="icon" 
                        className="h-8 w-8 text-blue-600"
                        title="Recordings"
                        onClick={() => {
                          setSelectedLead(lead);
                          setIsRecordingModalOpen(true);
                        }}
                      >
                        <Mic className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                <LeadMoney lead={lead} />
                {/* Progress timeline — full width below left+right sections */}
                {lead.stage && lead.stage !== 'N/A' && PIPELINE_STAGES.includes(lead.stage) && (
                  <div className="px-4 pb-3 border-t border-gray-50 overflow-x-auto scrollbar-thin">
                    <div className="flex items-center min-w-max gap-0 py-2 px-1">
                      {getVisitedStages(lead).map((stageName, index, arr) => {
                        const isCurrent = stageName === lead.stage;
                        const isRejected = stageName === 'Service Rejected';
                        const isVerified = stageName === 'Service Verified';
                        return (
                          <React.Fragment key={stageName}>
                            <div className="flex flex-col items-center">
                              <div className={cn(
                                "w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shadow-sm",
                                isRejected ? "bg-red-500" :
                                  isVerified ? "bg-teal-500" :
                                    "bg-green-500"
                              )}>
                                {isCurrent ? "..." : isRejected ? "✗" : "✓"}
                              </div>
                              <span className={cn(
                                "text-[9px] font-semibold uppercase mt-1.5 tracking-wide whitespace-nowrap",
                                isRejected ? "text-red-500" :
                                  isVerified ? "text-teal-600" :
                                    "text-gray-500"
                              )}>
                                {stageName}
                              </span>
                            </div>
                            {index < arr.length - 1 && (
                              <div className={cn(
                                "h-[2px] flex-1 min-w-[50px] max-w-[100px] mx-2",
                                isRejected ? "bg-red-400" : "bg-green-500"
                              )} style={{ marginTop: '-14px' }} />
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 px-4 py-2 border-t border-gray-50 bg-white">
                  <Button variant="outline" size="sm" className="h-8 text-xs bg-gray-50">Email Reply</Button>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" className="h-8 text-xs rounded-full">Call Attempts</Button>
                    <Button variant="outline" size="sm" className="h-8 text-xs rounded-full" onClick={() => handleOpenMeetingAttempts(lead)}>Meeting Attempts</Button>
                    <Button
                      variant="default"
                      size="sm"
                      className="h-8 text-xs rounded-full bg-blue-600"
                      onClick={() => setLocation(`/sales/quotation?lead_id=${lead._id}`)}
                      disabled={!canEditLead}
                    >
                      {lead.hasQuotation  ? 'Update Quotation' : 'Send Quotation'}
                    </Button>
                    {/* R&D product request — colour reflects R&D's decision on this
                        lead's request(s): grey = none, amber = pending, red = rejected,
                        green = approved (see itemRequestStatus in leadController.getLeads). */}
                    <Button
                      variant="outline"
                      size="sm"
                      className={cn(
                        "h-8 text-xs rounded-full",
                        lead.itemRequestStatus === 'Pending'  ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100" :
                        lead.itemRequestStatus === 'Rejected' ? "bg-red-50 text-red-700 border-red-200 hover:bg-red-100" :
                        lead.itemRequestStatus === 'Approved' ? "bg-green-50 text-green-700 border-green-200 hover:bg-green-100" :
                        "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                      )}
                      onClick={() => setItemRequestLead(lead)}
                      disabled={!canEditLead}
                    >
                      Add Request
                    </Button>
                    <Button
                      variant="outline"
                      size="sm" 
                      className="h-8 text-xs rounded-full bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100"
                      onClick={() => {
                        if (!lead.hasQuotation) {
                          toast({ title: "Required", description: "Please send a quotation first.", variant: "destructive" });
                          return;
                        }
                        handleOpenGoToAccountModal(lead);
                      }}
                      // One request at a time — the next payment can only be
                      // sent once Accounts has decided on the one waiting
                      // (server enforces the same, see uploadLeadDocuments).
                      disabled={requestPaymentCheckMutation.isPending || uploadLeadDocsMutation.isPending || lead.paymentCheckStatus === 'Pending'}
                      title={lead.paymentCheckStatus === 'Pending' ? 'A payment is already waiting for Accounts to verify' : undefined}
                    >
                      {lead.paymentCheckStatus === 'Pending' ? 'Verification Pending' :
                       lead.paymentCheckStatus === 'Paid' ? 'Payment Verified' :
                       lead.paymentCheckStatus === 'Partially Paid' ? 'Partial Payment Verified' :
                       'Check Payment'}
                    </Button>

                    <Button 
                      variant="outline" 
                      size="sm" 
                      className={cn(
                        "h-8 text-xs rounded-full",
                        lead.status === 'Won' 
                          ? "bg-green-600 text-white border-green-600 hover:bg-green-700" 
                          : "bg-green-50 text-green-700 border-green-200 hover:bg-green-100"
                      )}
                      onClick={() => {
                        if (lead.status !== 'Won') {
                          if (!lead.hasQuotation) {
                            toast({
                              title: "Quotation Required",
                              description: "Please send a quotation before marking the deal as Won.",
                              variant: "destructive"
                            });
                            return;
                          }
                          if (lead.paymentCheckStatus !== 'Paid' && lead.paymentCheckStatus !== 'Partially Paid') {
                            toast({
                              title: "Payment Verification Required",
                              description: "Deal can only be marked as Won after payment is verified by Accounts. Partial payment is also accepted.",
                              variant: "destructive"
                            });
                            return;
                          }
                          handleOpenWonChecklistModal(lead);
                        }
                      }}
                      disabled={(markAsWonMutation.isPending && markAsWonMutation.variables?.id === lead._id) || lead.status === 'Won'}
                    >
                      {lead.status === 'Won' ? (
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Deal Won
                        </span>
                      ) : (
                        (markAsWonMutation.isPending && markAsWonMutation.variables?.id === lead._id) ? 'Processing...' : 'Deal Won'
                      )}
                    </Button>

                    {/* Checklist is only relevant while the Service team is still verifying —
                        once the deal is Service Verified it's replaced by the Deal Verified
                        badge / Order Form actions below. */}
                    {lead.status === 'Won' && lead.stage !== 'Service Verified' && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-[10px] rounded-full bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 font-semibold"
                        onClick={() => handleViewChecklistStatus(lead)}
                        title="View Checklist Status"
                      >
                        <ShieldCheck className="h-3 w-3 mr-1" />
                        Checklist
                      </Button>
                    )}

                    {lead.stage === 'Service Verified' && (
                      <>
                        <span className="h-7 px-2 inline-flex items-center gap-1 text-[10px] rounded-full bg-teal-50 text-teal-700 border border-teal-200 font-semibold">
                          <ShieldCheck className="h-3 w-3" /> Deal Verified
                        </span>

                        {String(lead.assignedTo?._id || lead.assignedTo) === String(user?.id || user?._id) && (
                          lead.orderFormStatus === 'Submitted' ? (
                            <span className="h-7 px-2 inline-flex items-center text-[10px] rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                              Order Form Submitted
                            </span>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-[10px] rounded-full bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100 font-semibold"
                              onClick={() => handleOpenOrderFormModal(lead)}
                              title={lead.orderFormStatus === 'Returned' ? 'Accounts sent this back — click to correct and resubmit' : 'Fill Order Form'}
                            >
                              {lead.orderFormStatus === 'Returned' ? 'Correct Order Form' : 'Fill Order Form'}
                            </Button>
                          )
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Bottom Bar - Stats */}
                <div className="bg-gray-50 p-2 border-t border-gray-100 grid grid-cols-2 md:grid-cols-8 gap-2">
                  <div className="flex flex-col">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Next Follow-up</span>
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="flex items-center gap-1 text-xs text-gray-700 hover:text-blue-600 w-fit"
                          title="Click to change next follow-up date"
                        >
                          <span>{lead.nextFollowUpDate ? new Date(lead.nextFollowUpDate).toLocaleDateString() : 'dd-mm-yyyy'}</span>
                          <Calendar className="h-3 w-3 text-gray-400" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <CalendarPicker
                          mode="single"
                          // Feature 72: no day pre-selected when the lead has none (clicking a selected day un-selects it,
                          // so today couldn't be picked on a new lead); clicking the chosen day keeps it (onSelect undefined).
                          selected={lead.nextFollowUpDate ? new Date(lead.nextFollowUpDate) : undefined}
                          defaultMonth={lead.nextFollowUpDate ? new Date(lead.nextFollowUpDate) : new Date()}
                          onSelect={(date) => {
                            if (!date) return;
                            updateLeadMutation.mutate(
                              { id: lead._id, data: { nextFollowUpDate: date } },
                              { onSuccess: () => toast({ title: 'Updated', description: 'Next follow-up date updated' }) }
                            );
                          }}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Assigned to</span>
                    {/* Cruncher / Sales Head: inline quick-assign dropdown */}
                    {(isCruncher || isSalesHead) ? (
                      <select
                        className="text-xs border border-gray-200 rounded px-1 py-0.5 mt-0.5 bg-white text-gray-700 cursor-pointer hover:border-blue-400 focus:outline-none focus:border-blue-500 max-w-[130px]"
                        value={lead.assignedTo?._id || lead.assignedTo || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          // Feature 47: moving a lead that has an owner needs a reason.
                          if ((lead.assignedTo?._id || lead.assignedTo) && val && !passesOn(lead.assignedTo?._id || lead.assignedTo)) {
                            const u = assignableUsers.find((x) => x._id === val);
                            setReassign({ lead, to: val, toName: u?.fullName || u?.username });
                            return;
                          }
                          updateLeadMutation.mutate(
                            { id: lead._id, data: { assignedTo: val || null } },
                            {
                              onSuccess: () => {
                                toast({ title: 'Assigned', description: val ? 'Lead assigned successfully' : 'Lead unassigned' });
                              }
                            }
                          );
                        }}
                      >
                        <option value="">— Unassigned —</option>
                        {assignableUsers.map(u => (
                          <option key={u._id} value={u._id}>{u.fullName || u.username}</option>
                        ))}
                      </select>
                    ) : (
                      <span className={`text-xs font-medium mt-0.5 ${lead.assignedTo ? 'text-gray-700' : 'text-amber-600'}`}>
                        {lead.assignedTo?.fullName || '⚠ Unassigned'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Stage</span>
                    <span className={cn(
                      "text-xs font-semibold mt-0.5 px-2 py-0.5 rounded-full w-fit",
                      lead.stage?.toLowerCase() === 'hot' ? "bg-red-100 text-red-700" :
                        lead.stage?.toLowerCase() === 'warm' ? "bg-orange-100 text-orange-700" :
                          lead.stage?.toLowerCase() === 'cold' ? "bg-sky-100 text-sky-700" :
                            lead.stage?.toLowerCase() === 'star lead' ? "bg-yellow-100 text-yellow-700" :
                              lead.stage?.toLowerCase() === 'followup' ? "bg-violet-100 text-violet-700" :
                                lead.stage?.toLowerCase() === 'pending' ? "bg-amber-100 text-amber-700" :
                                  lead.stage === 'Service Verified' ? "bg-teal-100 text-teal-700" :
                                    lead.stage === 'Service Rejected' ? "bg-red-100 text-red-700" :
                                      "bg-gray-100 text-gray-700"
                    )}>
                      {lead.stage || 'N/A'}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Status</span>
                    <span className={cn(
                      "text-xs font-semibold mt-0.5 px-2 py-0.5 rounded-full w-fit",
                      lead.status?.toLowerCase() === 'hot' ? "bg-red-100 text-red-700" :
                        lead.status?.toLowerCase() === 'warm' ? "bg-orange-100 text-orange-700" :
                          lead.status?.toLowerCase() === 'cold' ? "bg-sky-100 text-sky-700" :
                            lead.status?.toLowerCase() === 'star lead' ? "bg-yellow-100 text-yellow-700" :
                              lead.status?.toLowerCase() === 'followup' ? "bg-violet-100 text-violet-700" :
                                lead.status?.toLowerCase() === 'pending' ? "bg-amber-100 text-amber-700" :
                                  lead.status?.toLowerCase() === 'won' ? "bg-green-100 text-green-700" :
                                    "bg-blue-100 text-blue-700"
                    )}>
                      {lead.status || 'New'}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Source</span>
                    <span className="text-xs text-gray-700 line-clamp-1">{lead.source}{lead.enquiryType ? ` · ${lead.enquiryType}` : ''}{lead.viaBot ? ' · via AI Bot' : ''}</span>
                    <AiLabelChip lead={lead} className="mt-0.5 self-start" />{/* feature 77 */}
                  </div>
                  <div className="flex flex-col col-span-2 md:col-span-2">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Observer</span>
                    <div className="flex items-center">
                      <span className="text-xs text-gray-700 font-medium whitespace-nowrap">{lead.observer?.fullName || 'N/A'}</span>
                      <div className="flex items-center bg-white border border-gray-200 rounded shadow-sm overflow-hidden ml-auto">
                        {/* F2: no Call / WhatsApp for a lead with no number */}
                        {realMobile(lead.mobile) && (<>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-8 border-r border-gray-100 rounded-none hover:bg-blue-50 text-blue-600"
                          onClick={() => {
                            setDialpadLead(lead);
                            setDialpadInput(lead.mobile || '');
                            setIsDialpadOpen(true);
                          }}
                          title="Call Lead"
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-8 border-r border-gray-100 rounded-none hover:bg-green-50 text-green-600"
                          onClick={async () => {
                            const text = `Hello ${lead.contactPerson || lead.companyName || ''}, this is Samtek Machinery regarding your enquiry for ${lead.productRequired || 'our products'}. How can we assist you further?`;
                            const result = await sendWhatsApp(lead.mobile, text);
                            if (result.automatic) {
                              toast({ title: 'Sent!', description: 'Message sent automatically via WhatsApp' });
                            }
                          }}
                          title="WhatsApp Message"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </Button>
                        </>)}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-8 border-r border-gray-100 rounded-none hover:bg-blue-50 text-blue-700"
                          onClick={() => { setEmailModalLead(lead); setIsEmailModalOpen(true); }}
                          title="Send Email"
                        >
                          <Mail className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-8 rounded-none hover:bg-purple-50 text-purple-600"
                          title="Schedule Meeting"
                          onClick={() => handleOpenMeetingModal(lead)}
                        >
                          <Handshake className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {leadsPagination.pages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4">
          <Button
            variant="outline" size="sm"
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={leadsPagination.page <= 1}
          >
            Previous
          </Button>
          <span className="text-sm text-gray-500">
            Page {leadsPagination.page} of {leadsPagination.pages} ({leadsPagination.total} leads)
          </span>
          <Button
            variant="outline" size="sm"
            onClick={() => setPage(p => p + 1)}
            disabled={leadsPagination.page >= leadsPagination.pages}
          >
            Next
          </Button>
        </div>
      )}

      {/* Multi-step Add Lead Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={handleCloseModal}>
        <DialogContent className={cn(
          "transition-all duration-300 overflow-hidden p-0",
          step === 1 ? "max-w-md" : "max-w-6xl"
        )}>
          {/* Progress Indicator for Step 2 and 3 */}
          {step > 1 && (
            <div className="bg-blue-600 p-4 text-white flex justify-between items-center">
              <h2 className="text-xl font-bold">{step === 2 ? "Add A New Leads" : "Buyer's Company Details"}</h2>
              <div className="flex items-center gap-2">
                <div className={cn("h-2 w-12 rounded-full", step >= 2 ? "bg-white" : "bg-blue-400")} />
                <div className={cn("h-2 w-12 rounded-full", step >= 3 ? "bg-white" : "bg-blue-400")} />
                <button onClick={handleCloseModal} className="ml-4 hover:bg-blue-700 p-1 rounded">
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>
          )}

          <div className="p-6 overflow-y-auto max-h-[85vh]">
            {/* Step 1: Mandatory Check */}
            {step === 1 && (
              <div className="space-y-6">
                <DialogHeader>
                  <DialogTitle className="text-2xl font-bold">Add New Lead</DialogTitle>
                  <button onClick={handleCloseModal} className="absolute right-4 top-4 text-gray-400 hover:text-gray-600">
                    <X className="h-6 w-6" />
                  </button>
                </DialogHeader>

                <div className="bg-blue-50 border border-blue-200 p-3 rounded-md text-blue-700 text-sm font-medium">
                  Buyer's Mobile number is mandatory to add a new lead. Email is optional.
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="mobile" className="font-bold">Mobile <span className="text-red-500">*</span></Label>
                    <Input
                      id="mobile"
                      name="mobile"
                      type="tel"
                      placeholder="Enter 10-digit mobile number"
                      value={formData.mobile}
                      onChange={handleInputChange}
                      maxLength={10}
                      inputMode="numeric"
                      autoComplete="off"
                    />
                    {formData.mobile && formData.mobile.length > 0 && formData.mobile.length < 10 && (
                      <p className="text-xs text-amber-600">{10 - formData.mobile.length} more digits required</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email" className="font-bold">E-mail <span className="text-gray-400 font-normal">(optional)</span></Label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="Enter email (e.g. user@example.com)"
                      value={formData.email}
                      onChange={handleInputChange}
                      autoComplete="off"
                    />
                  </div>
                </div>

                {/* Feature 51: the same buyer's leads, and the choice to add a new enquiry. */}
                {existingLead?.exists ? (
                  <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3">
                    <p className="text-sm font-semibold text-amber-900">This buyer has {existingLead.count} earlier lead{existingLead.count === 1 ? '' : 's'}{existingLead.count > 10 ? ' (latest 10 shown)' : ''}</p>
                    <p className="text-xs text-amber-800">A new enquiry gets its own lead, linked to these. If it is the same enquiry, open the earlier lead instead.</p>
                    <BuyerMatchList rows={existingLead.matches} onShow={(code) => { handleCloseModal(); setSearchTerm(code); }} />
                    <div className="flex gap-2 pt-1">
                      <Button className="flex-1 bg-blue-600 hover:bg-blue-700 font-bold" onClick={() => { setExistingLead(null); setStep(2); }}>Add a new enquiry</Button>
                      <Button variant="outline" onClick={() => setExistingLead(null)}>Change number</Button>
                    </div>
                  </div>
                ) : (
                <Button
                  className="w-full bg-blue-600 hover:bg-blue-700 py-6 text-lg font-bold"
                  onClick={handleInitialCheck}
                >
                  Save & Proceed
                </Button>
                )}
              </div>
            )}

            {/* Step 2: Basic Lead Information */}
            {step === 2 && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2 md:col-span-2 relative">
                    <Label className="font-bold">Product / Service Required <span className="text-red-500">*</span></Label>
                    <ProductPlantPicker
                      selected={selectedProducts}
                      onChange={(next) => {
                        setSelectedProducts(next);
                        setFormData(prev => ({ ...prev, productRequired: picksText(next), productPicks: picksPayload(next) })); // feature 68
                      }}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Select Source <span className="text-red-500">*</span></Label>
                    <Select value={formData.source} onValueChange={(val) => setFormData(p => ({ ...p, source: val }))}>
                      <SelectTrigger className="border-gray-300">
                        <SelectValue placeholder="-- Select Source --" />
                      </SelectTrigger>
                      <SelectContent>
                        {(dynSources || ['Direct Visit', 'IndiaMART', 'TradeIndia', 'Website']).map(s => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <Label className="font-bold">Describe Requirements</Label>
                    <textarea
                      name="describeRequirements"
                      className="w-full min-h-[100px] border border-gray-300 rounded-md p-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Enter detailed requirements..."
                      value={formData.describeRequirements}
                      onChange={handleInputChange}
                      autoComplete="off"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Attach File (if any)</Label>
                    <div className="flex items-center gap-2">
                      <Input type="file" className="cursor-pointer border-gray-300" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Email ID</Label>
                    <Input value={formData.email} disabled className="bg-gray-100 border-gray-300" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Mobile</Label>
                    <Input value={formData.mobile} disabled className="bg-gray-100 border-gray-300" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Contact Person <span className="text-red-500">*</span></Label>
                    <Input
                      name="contactPerson"
                      placeholder="Contact Person (sirf text)"
                      value={formData.contactPerson}
                      onChange={handleInputChange}
                      className="border-gray-300"
                      autoComplete="off"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Company Name <span className="text-red-500">*</span></Label>
                    <Input
                      name="companyName"
                      placeholder="Company Name"
                      value={formData.companyName}
                      onChange={handleInputChange}
                      className="border-gray-300"
                      autoComplete="off"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Select Country <span className="text-red-500">*</span></Label>
                    <Select
                      value={countryIso}
                      onValueChange={(val) => {
                        const c = Country.getCountryByCode(val);
                        setCountryIso(val);
                        setStateIso('');
                        setFormData(p => ({ ...p, country: c?.name || val, state: '', city: '' }));
                      }}
                    >
                      <SelectTrigger className="border-gray-300">
                        <SelectValue placeholder="-- Select Country --" />
                      </SelectTrigger>
                      <SelectContent>
                        {Country.getAllCountries().map(c => (
                          <SelectItem key={c.isoCode} value={c.isoCode}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Assign To <span className="text-red-500">*</span></Label>
                    <Select
                      value={formData.assignedTo}
                      onValueChange={(val) => setFormData(p => ({ ...p, assignedTo: val }))}
                    >
                      <SelectTrigger className="border-gray-300">
                        <SelectValue placeholder="-- Select User --" />
                      </SelectTrigger>
                      <SelectContent>
                        {assignableUsers.map(u => (
                          <SelectItem key={u._id} value={u._id}>
                            {u.fullName} ({u.role})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Select State</Label>
                    <Select
                      value={stateIso}
                      disabled={!countryIso}
                      onValueChange={(val) => {
                        const s = State.getStateByCodeAndCountry(val, countryIso);
                        setStateIso(val);
                        setFormData(p => ({ ...p, state: s?.name || val, city: '' }));
                      }}
                    >
                      <SelectTrigger className="border-gray-300">
                        <SelectValue placeholder="-- Select State --" />
                      </SelectTrigger>
                      <SelectContent>
                        {State.getStatesOfCountry(countryIso).map(s => (
                          <SelectItem key={s.isoCode} value={s.isoCode}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Select City</Label>
                    {(() => {
                      const cities = (countryIso && stateIso) ? City.getCitiesOfState(countryIso, stateIso) : [];
                      return cities.length > 0 ? (
                        <Select
                          value={formData.city}
                          disabled={!stateIso}
                          onValueChange={(val) => setFormData(p => ({ ...p, city: val }))}
                        >
                          <SelectTrigger className="border-gray-300">
                            <SelectValue placeholder="-- Select City --" />
                          </SelectTrigger>
                          <SelectContent>
                            {cities.map(c => (
                              <SelectItem key={c.name} value={c.name}>{c.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          name="city"
                          placeholder={stateIso ? "Enter City (not in list)" : "Select a state first"}
                          value={formData.city}
                          onChange={handleInputChange}
                          disabled={!stateIso}
                          className="border-gray-300"
                          autoComplete="off"
                        />
                      );
                    })()}
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Enquiry Received Date <span className="text-red-500">*</span></Label>
                    <Input
                      type="date"
                      name="enquiryDate"
                      value={formData.enquiryDate}
                      onChange={handleInputChange}
                      className="border-gray-300"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Next Follow Up Date <span className="text-red-500">*</span></Label>
                    <Input
                      type="date"
                      name="nextFollowUpDate"
                      value={formData.nextFollowUpDate}
                      onChange={handleInputChange}
                      className="border-gray-300"
                    />
                  </div>
                </div>

                <div className="flex justify-between pt-6 border-t border-gray-100">
                  <Button variant="outline" onClick={handlePrevStep}>Back</Button>
                  <Button className="bg-blue-600 hover:bg-blue-700 px-8 font-bold" onClick={handleNextStep}>
                    Add Lead & Proceed
                  </Button>
                </div>
              </div>
            )}

            {/* Step 3: Buyer's Company Details */}
            {step === 3 && (
              <div className="space-y-6">
                {/* Success Message Header */}
                <div className="bg-green-50 border border-green-200 p-3 rounded-md text-green-700 text-sm flex items-center gap-2 mb-6">
                  <CheckCircle2 className="h-5 w-5" />
                  A new lead has been added successfully and the lead id is {formData.leadCode || "TEMP"}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label className="font-bold">Company Name</Label>
                    <Input name="companyName" value={formData.companyName} onChange={handleInputChange} className="border-gray-300" autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Select Country <span className="text-red-500">*</span></Label>
                    <Input value={formData.country} disabled className="bg-gray-100 border-gray-300" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Contact Person <span className="text-red-500">*</span></Label>
                    <Input name="contactPerson" value={formData.contactPerson} onChange={handleInputChange} className="border-gray-300" autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Designation</Label>
                    <Input name="designation" placeholder="Designation (sirf text)" value={formData.designation} onChange={handleInputChange} className="border-gray-300" autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Mobile</Label>
                    <Input value={formData.mobile} disabled className="bg-gray-100 border-gray-300" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Alternate Mobile</Label>
                    <Input
                      name="alternateMobile"
                      placeholder="10-digit Alternate Mobile"
                      value={formData.alternateMobile}
                      onChange={handleInputChange}
                      className="border-gray-300"
                      type="tel"
                      maxLength={10}
                      inputMode="numeric"
                      autoComplete="off"
                    />
                  </div>

                  {/* Phone Fields */}
                  {/* <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-2">
                      <Label className="font-bold">Phone</Label>
                      <Input value="+91" disabled className="bg-gray-100 border-gray-300" />
                    </div>
                    <div className="space-y-2">
                      <Label className="font-bold">Area</Label>
                      <Input name="phone.areaCode" placeholder="Area" value={formData.phone.areaCode} onChange={handleInputChange} className="border-gray-300" />
                    </div>
                    <div className="space-y-2">
                      <Label className="font-bold">Phone</Label>
                      <Input name="phone.number" placeholder="Phone" value={formData.phone.number} onChange={handleInputChange} className="border-gray-300" />
                    </div>
                  </div> */}

                  {/* Alt Phone Fields */}
                  {/* <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-2">
                      <Label className="font-bold">Alternate Phone</Label>
                      <Input value="+91" disabled className="bg-gray-100 border-gray-300" />
                    </div>
                    <div className="space-y-2">
                      <Label className="font-bold">Area</Label>
                      <Input name="alternatePhone.areaCode" placeholder="Area" value={formData.alternatePhone.areaCode} onChange={handleInputChange} className="border-gray-300" />
                    </div>
                    <div className="space-y-2">
                      <Label className="font-bold">Alt. Phone</Label>
                      <Input name="alternatePhone.number" placeholder="Alt. Phone" value={formData.alternatePhone.number} onChange={handleInputChange} className="border-gray-300" />
                    </div>
                  </div> */}

                  <div className="space-y-2">
                    <Label className="font-bold">Email</Label>
                    <Input value={formData.email} disabled className="bg-gray-100 border-gray-300" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Alternate Email</Label>
                    <Input name="alternateEmail" placeholder="Alternate Email" value={formData.alternateEmail} onChange={handleInputChange} className="border-gray-300" autoComplete="off" />
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <Label className="font-bold">Address</Label>
                    <textarea
                      name="address"
                      className="w-full min-h-[80px] border border-gray-300 rounded-md p-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Address"
                      value={formData.address}
                      onChange={handleInputChange}
                      autoComplete="off"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Select State</Label>
                    <Input value={formData.state} disabled className="bg-gray-100 border-gray-300" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Select City</Label>
                    <Input value={formData.city} disabled className="bg-gray-100 border-gray-300" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">PIN / ZIP Code</Label>
                    <Input name="pincode" placeholder="6-digit Pincode" value={formData.pincode} onChange={handleInputChange} className="border-gray-300" type="tel" maxLength={6} inputMode="numeric" autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Customer Type</Label>
                    <Select value={formData.customerType} onValueChange={(val) => setFormData(p => ({ ...p, customerType: val }))}>
                      <SelectTrigger className="border-gray-300">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        {(dynBizTypes || ['Distributor', 'Retailer', 'Wholesaler', 'End User']).map(bt => (
                          <SelectItem key={bt} value={bt}>{bt}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">GST Number</Label>
                    <Input name="gstNumber" placeholder="GST Number (15 characters)" value={formData.gstNumber} onChange={handleInputChange} className="border-gray-300" maxLength={15} style={{ textTransform: 'uppercase' }} autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">PAN</Label>
                    <Input name="pan" placeholder="PAN (e.g. ABCDE1234F)" value={formData.pan} onChange={handleInputChange} className="border-gray-300" maxLength={10} style={{ textTransform: 'uppercase' }} autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">IEC</Label>
                    <Input name="iec" placeholder="IEC (10 characters)" value={formData.iec} onChange={handleInputChange} className="border-gray-300" maxLength={10} style={{ textTransform: 'uppercase' }} autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">TAN</Label>
                    <Input name="tan" placeholder="TAN (10 characters)" value={formData.tan} onChange={handleInputChange} className="border-gray-300" maxLength={10} style={{ textTransform: 'uppercase' }} autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">CIN / LLPIN</Label>
                    <Input name="cin" placeholder="CIN/LLPIN (max 21 characters)" value={formData.cin} onChange={handleInputChange} className="border-gray-300" maxLength={21} style={{ textTransform: 'uppercase' }} autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Website (E.g. https://www.lmsbaba.com)</Label>
                    <Input name="website" placeholder="Type Website" value={formData.website} onChange={handleInputChange} className="border-gray-300" autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Source <span className="text-red-500">*</span></Label>
                    <Input value={formData.source} disabled className="bg-gray-100 border-gray-300" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Profile</Label>
                    <Input name="profile" placeholder="Profile" value={formData.profile} onChange={handleInputChange} className="border-gray-300" autoComplete="off" />
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">Reference</Label>
                    <Input name="reference" placeholder="Reference" value={formData.reference} onChange={handleInputChange} className="border-gray-300" autoComplete="off" />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-6 border-t border-gray-100">
                  <Button variant="outline" onClick={handlePrevStep}>Back</Button>
                  <Button
                    className="bg-blue-600 hover:bg-blue-700 px-8 font-bold"
                    onClick={handleSubmit}
                    disabled={createLeadMutation.isPending}
                  >
                    {createLeadMutation.isPending ? "Saving..." : "Save Details"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      {/* Edit Buyer Details Modal */}
      <Dialog open={isEditBuyerModalOpen} onOpenChange={setIsEditBuyerModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-0 border-none shadow-xl">
          <DialogTitle className="sr-only">Edit Buyer Details</DialogTitle>
          <div className="bg-white p-6 border-b border-gray-100 flex justify-between items-center sticky top-0 z-10">
            <div>
              <h2 className="text-xl font-bold text-gray-800">Edit Buyer Details</h2>
              <p className="text-gray-500 text-xs mt-0.5">Update contact and company information</p>
            </div>
            <button onClick={() => setIsEditBuyerModalOpen(false)} className="hover:bg-gray-100 p-2 rounded-full transition-colors">
              <X className="h-5 w-5 text-gray-400" />
            </button>
          </div>

          <div className="p-6 space-y-6 bg-white">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Personal Details */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-blue-600 uppercase tracking-wider">Personal Details</h3>
                
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-600 uppercase">Contact Person Name</Label>
                    <Input name="contactPerson" value={formData.contactPerson} onChange={handleInputChange} className="h-9" />
                  </div>
                  
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-600 uppercase">Designation</Label>
                    <Input name="designation" value={formData.designation} onChange={handleInputChange} className="h-9" />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-600 uppercase">Mobile Number</Label>
                      <Input name="mobile" value={formData.mobile} onChange={handleInputChange} className="h-9" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-600 uppercase">Alt. Mobile</Label>
                      <Input name="alternateMobile" value={formData.alternateMobile} onChange={handleInputChange} className="h-9" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-600 uppercase">Email ID</Label>
                    <Input name="email" value={formData.email} onChange={handleInputChange} className="h-9" />
                  </div>

                  {/* Only a head / Cruncher moves a lead; from one person to another needs a reason (feature 47, decision E). */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-600 uppercase">{canMoveLead ? 'Assign To' : 'Assigned To'}</Label>
                    {canMoveLead ? (
                      <Select
                        value={formData.assignedTo}
                        onValueChange={(val) => setFormData(p => ({ ...p, assignedTo: val }))}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Nobody yet" />
                        </SelectTrigger>
                        <SelectContent>
                          {assignableUsers.map(u => (
                            <SelectItem key={u._id} value={u._id}>
                              {u.fullName} ({u.role})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="flex h-9 items-center text-sm text-gray-700">{formData.ownerName || 'Nobody yet'}</p>
                    )}
                  </div>
                  {editNeedsReason && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-600 uppercase">Why is the lead moving? <span className="text-red-500">*</span></Label>
                      <Input className="h-9" placeholder="Required, kept on the lead" value={formData.assignReason || ''} onChange={(e) => setFormData(p => ({ ...p, assignReason: e.target.value }))} />
                    </div>
                  )}
                </div>
              </div>

              {/* Company Details */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-blue-600 uppercase tracking-wider">Company Details</h3>
                
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-600 uppercase">Company Name</Label>
                    <Input name="companyName" value={formData.companyName} onChange={handleInputChange} className="h-9" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-600 uppercase">Website</Label>
                    <Input name="website" value={formData.website} onChange={handleInputChange} className="h-9" placeholder="https://..." />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-600 uppercase">GST Number</Label>
                      <Input name="gstNumber" value={formData.gstNumber} onChange={handleInputChange} className="h-9" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-600 uppercase">PAN Number</Label>
                      <Input name="pan" value={formData.pan} onChange={handleInputChange} className="h-9" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-600 uppercase">Customer Type</Label>
                    <Select value={formData.customerType} onValueChange={(val) => setFormData(p => ({ ...p, customerType: val }))}>
                      <SelectTrigger className="h-9">
                        <SelectValue placeholder="Select Type" />
                      </SelectTrigger>
                      <SelectContent>
                        {(dynBizTypes || ['Distributor', 'Retailer', 'Wholesaler', 'End User', 'Manufacturer', 'Trader']).map(bt => (
                          <SelectItem key={bt} value={bt}>{bt}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {/* Feature 52: only the Sales Head / Company Admin correct the source and lead date (recorded in the history). */}
                  {SOURCE_HEADS.includes(user?.role) && (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-600 uppercase">Source</Label>
                        <Select value={formData.source} onValueChange={(val) => setFormData(p => ({ ...p, source: val }))}>
                          <SelectTrigger className="h-9"><SelectValue placeholder="Source" /></SelectTrigger>
                          <SelectContent>
                            {[...new Set([formData.source, ...(dynSources || ['Direct Visit', 'IndiaMART', 'TradeIndia', 'Website'])].filter(Boolean))].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-600 uppercase">Lead date</Label>
                        <Input type="date" className="h-9" value={formData.leadDateDay || ''} onChange={(e) => setFormData(p => ({ ...p, leadDateDay: e.target.value }))} />
                      </div>
                      <p className="col-span-2 text-[11px] text-gray-500">Corrections to the source or lead date are recorded in the lead's history.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Location */}
            <div className="space-y-4 pt-4 border-t border-gray-100">
              <h3 className="text-sm font-bold text-blue-600 uppercase tracking-wider">Location Details</h3>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-3 space-y-1.5">
                  <Label className="text-xs font-semibold text-gray-600 uppercase">Full Address</Label>
                  <textarea 
                    name="address" 
                    value={formData.address} 
                    onChange={handleInputChange}
                    className="w-full min-h-[60px] border border-gray-200 rounded-md p-2 text-sm focus:ring-1 focus:ring-blue-500 focus:outline-none"
                    placeholder="Street, Landmark, etc."
                  />
                </div>

                {/* F3 (19 Dec 2026): Country → State → City from lists, as Add Lead */}
                <LocationPicker country={formData.country} state={formData.state} city={formData.city} onChange={(p) => setFormData((f) => ({ ...f, ...p }))} />

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-gray-600 uppercase">Pincode</Label>
                  <Input name="pincode" value={formData.pincode} onChange={handleInputChange} className="h-9" />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-6 sticky bottom-0 bg-white pb-4 border-t border-gray-100 mt-6">
              <Button variant="outline" onClick={() => setIsEditBuyerModalOpen(false)} className="h-9 px-6 text-xs font-bold uppercase tracking-wider">
                Cancel
              </Button>
              <Button 
                onClick={() => updateLeadMutation.mutate({ id: editingLeadId, data: {
                  ...trimLocation(Object.fromEntries(['email', 'mobile', 'contactPerson', 'companyName', 'country', 'state', 'city', 'designation', 'alternateMobile', 'address', 'pincode', 'website', 'gstNumber', 'pan', 'customerType', 'productRequired'].map((k) => [k, formData[k]]))), // F3: country / state / city trimmed
                  // The owner only when a head / Cruncher changed it, with the reason when it had one.
                  ...(editMovesLead ? { assignedTo: formData.assignedTo, ...(editNeedsReason ? { assignReason: formData.assignReason.trim() } : {}) } : {}),
                  // Feature 52: the source / lead date are sent only by the heads (the server refuses others' changes).
                  ...(SOURCE_HEADS.includes(user?.role) ? { source: formData.source, leadDate: formData.leadDateDay || undefined } : {}),
                } })} 
                className="bg-blue-600 hover:bg-blue-700 text-white h-9 px-10 text-xs font-bold uppercase tracking-wider shadow-sm"
                disabled={updateLeadMutation.isPending || (editNeedsReason && (formData.assignReason || '').trim().length < 3)}
              >
                {updateLeadMutation.isPending ? "Updating..." : "Save Changes"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {/* Edit Lead Title & Description Modal */}
      <Dialog open={isEditReqModalOpen} onOpenChange={setIsEditReqModalOpen}>
        <DialogContent className="max-w-md p-0 border-none shadow-xl overflow-hidden rounded-xl">
          <DialogTitle className="sr-only">Edit Lead Title & Description</DialogTitle>
          <div className="bg-white p-5 border-b flex justify-between items-center">
            <h2 className="text-lg font-bold text-gray-800">Edit Lead Title & Description</h2>
            <button onClick={() => setIsEditReqModalOpen(false)} className="hover:bg-gray-100 p-1.5 rounded-full transition-colors text-gray-400">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="p-6 space-y-5 bg-white">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Lead Title:</Label>
              <ProductPlantPicker
                selected={editSelectedProducts}
                onChange={(next) => {
                  setEditSelectedProducts(next);
                  setReqFormData(p => ({ ...p, productRequired: picksText(next), productPicks: picksPayload(next) })); // feature 68
                }}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Describe Requirements <span className="text-red-500">*</span>:</Label>
              <textarea 
                value={reqFormData.describeRequirements} 
                onChange={(e) => setReqFormData(p => ({ ...p, describeRequirements: e.target.value }))}
                className="w-full min-h-[120px] border border-gray-200 rounded-lg p-3 text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 focus:outline-none transition-all"
                placeholder="Describe detailed requirements here..."
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-50">
              <Button variant="ghost" onClick={() => setIsEditReqModalOpen(false)} className="h-10 px-6 font-medium text-gray-500 hover:bg-gray-100">
                Cancel
              </Button>
              <Button 
                onClick={() => {
                  updateLeadMutation.mutate(
                    { id: editingLeadId, data: reqFormData },
                    { onSuccess: () => setIsEditReqModalOpen(false) }
                  );
                }} 
                className="bg-blue-600 hover:bg-blue-700 text-white h-10 px-8 font-bold shadow-sm transition-all active:scale-95"
                disabled={updateLeadMutation.isPending}
              >
                {updateLeadMutation.isPending ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {/* Quotation send-history */}
      <QuotationHistoryModal
        leadId={quotationHistoryLead?._id}
        leadCode={quotationHistoryLead?.leadCode}
        open={!!quotationHistoryLead}
        onOpenChange={(open) => { if (!open) setQuotationHistoryLead(null); }}
      />

      {/* R&D product request — raised straight from the lead card */}
      <SalesItemRequestModal
        leadId={itemRequestLead?._id}
        leadCode={itemRequestLead?.leadCode}
        open={!!itemRequestLead}
        onOpenChange={(open) => { if (!open) setItemRequestLead(null); }}
      />

      {/* Lead & Quotation Settings — Sales Head proposes changes, Company Admin approves */}
      <Dialog open={isLeadSettingsOpen} onOpenChange={setIsLeadSettingsOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Lead &amp; Quotation Settings</DialogTitle>
            <DialogDescription>Propose add/edit/delete changes — your Company Admin approves before they go live.</DialogDescription>
          </DialogHeader>
          <LeadSettingsRequestPanel />
        </DialogContent>
      </Dialog>

      {/* Filter Dialog */}
      <Dialog open={isFilterDialogOpen} onOpenChange={setIsFilterDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Advanced Filters</DialogTitle>
            <DialogDescription>Filter leads by multiple criteria</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-4">
            <div className="space-y-2">
              <Label>State</Label>
              <SearchableSelect
                value={filters.state}
                placeholder="Select state..."
                searchPlaceholder="Search state..."
                options={State.getStatesOfCountry('IN').map(s => s.name)}
                onSelect={(name) => {
                  const s = State.getStatesOfCountry('IN').find(s => s.name === name);
                  setFilterStateIso(s?.isoCode || '');
                  setFilters(prev => ({ ...prev, state: name, city: '' }));
                }}
              />
            </div>
            <div className="space-y-2">
              <Label>City</Label>
              <SearchableSelect
                value={filters.city}
                placeholder={filterStateIso ? "Select city..." : "Select a state first"}
                searchPlaceholder="Search city..."
                disabled={!filterStateIso}
                options={filterStateIso ? City.getCitiesOfState('IN', filterStateIso).map(c => c.name) : []}
                onSelect={(name) => handleFilterChange('city', name)}
              />
            </div>
            <div className="space-y-2">
              <Label>Source</Label>
              <Select value={filters.source} onValueChange={(val) => handleFilterChange('source', val)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Source" />
                </SelectTrigger>
                <SelectContent>
                  {filterSources.map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Customer Type</Label>
              <Select value={filters.customerType} onValueChange={(val) => handleFilterChange('customerType', val)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Type" />
                </SelectTrigger>
                <SelectContent>
                  {(dynBizTypes || ['Distributor', 'Retailer', 'Wholesaler', 'End User']).map(bt => (
                    <SelectItem key={bt} value={bt}>{bt}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Lead Status</Label>
              <Select value={filters.leadStatus} onValueChange={(val) => handleFilterChange('leadStatus', val)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Status" />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Feature 77: the AI Bot's leads, by the AI's own label */}
            <div className="space-y-2">
              <Label>AI label</Label>
              <Select value={filters.aiLabel} onValueChange={(val) => handleFilterChange('aiLabel', val)}>
                <SelectTrigger>
                  <SelectValue placeholder="Any lead" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any AI Bot lead</SelectItem>
                  <SelectItem value="Hot">AI: Hot</SelectItem>
                  <SelectItem value="Warm">AI: Warm</SelectItem>
                  <SelectItem value="Cold">AI: Cold</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Assigned To</Label>
              <Select value={filters.assignedTo} onValueChange={(val) => handleFilterChange('assignedTo', val)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select User" />
                </SelectTrigger>
                <SelectContent>
                  {assignableUsers.map(u => (
                    <SelectItem key={u._id} value={u._id}>{u.fullName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Enquiry Date From</Label>
              <Input 
                type="date" 
                value={filters.enquiryDateFrom} 
                onChange={(e) => handleFilterChange('enquiryDateFrom', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Enquiry Date To</Label>
              <Input 
                type="date" 
                value={filters.enquiryDateTo} 
                onChange={(e) => handleFilterChange('enquiryDateTo', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Follow-up Date From</Label>
              <Input 
                type="date" 
                value={filters.nextFollowUpDateFrom} 
                onChange={(e) => handleFilterChange('nextFollowUpDateFrom', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Follow-up Date To</Label>
              <Input 
                type="date" 
                value={filters.nextFollowUpDateTo} 
                onChange={(e) => handleFilterChange('nextFollowUpDateTo', e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 mt-4">
            <Button variant="outline" onClick={resetFilters}>Reset Filters</Button>
            <Button className="bg-blue-600 hover:bg-blue-700" onClick={applyFilters}>Show Result</Button>
          </div>
        </DialogContent>
      </Dialog>
      {/* Company Details Modal */}
      <Dialog open={isCompanyModalOpen} onOpenChange={setIsCompanyModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center gap-2">
              <Eye className="h-5 w-5 text-blue-600" />
              Company Details
            </DialogTitle>
          </DialogHeader>
          {selectedLead && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
              <div className="flex flex-col gap-1 border-b pb-2">
                <span className="text-xs text-gray-400 font-bold uppercase">Lead ID</span>
                <span className="text-sm font-semibold">{selectedLead.leadCode}</span>
              </div>
              <div className="flex flex-col gap-1 border-b pb-2">
                <span className="text-xs text-gray-400 font-bold uppercase">Company Name</span>
                <span className="text-sm font-semibold">{selectedLead.companyName}</span>
              </div>
              <div className="flex flex-col gap-1 border-b pb-2">
                <span className="text-xs text-gray-400 font-bold uppercase">Contact Person</span>
                <span className="text-sm font-semibold">{selectedLead.contactPerson}</span>
              </div>
              <div className="flex flex-col gap-1 border-b pb-2">
                <span className="text-xs text-gray-400 font-bold uppercase">Country</span>
                <span className="text-sm font-semibold">{selectedLead.country}</span>
              </div>
              <div className="flex flex-col gap-1 border-b pb-2">
                <span className="text-xs text-gray-400 font-bold uppercase">State</span>
                <span className="text-sm font-semibold">{selectedLead.state || 'N/A'}</span>
              </div>
              <div className="flex flex-col gap-1 border-b pb-2">
                <span className="text-xs text-gray-400 font-bold uppercase">City</span>
                <span className="text-sm font-semibold">{selectedLead.city || 'N/A'}</span>
              </div>
              <div className="flex flex-col gap-1 border-b pb-2">
                <span className="text-xs text-gray-400 font-bold uppercase">Email</span>
                <span className="text-sm font-semibold">{selectedLead.email}</span>
              </div>
              <div className="flex flex-col gap-1 border-b pb-2">
                <span className="text-xs text-gray-400 font-bold uppercase">Mobile</span>
                <span className="text-sm font-semibold">{realMobile(selectedLead.mobile) || <span className="italic font-normal text-gray-400">{NO_NUMBER}</span>}</span>
              </div>
              <div className="flex flex-col gap-1 border-b pb-2 md:col-span-2">
                <span className="text-xs text-gray-400 font-bold uppercase">Source</span>
                <span className="text-sm font-semibold">{selectedLead.source}</span>
              </div>
            </div>
          )}
          <div className="flex justify-end mt-4">
            <Button onClick={() => setIsCompanyModalOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Manage Document List Modal */}
      <Dialog open={isDocumentModalOpen} onOpenChange={setIsDocumentModalOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Manage Document List</DialogTitle>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end bg-gray-50 p-4 rounded-lg">
              <div className="space-y-2">
                <Label className="font-bold">Type <span className="text-red-500">*</span></Label>
                <Select value={docType} onValueChange={setDocType}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="Select Type" />
                  </SelectTrigger>
                  <SelectContent>
                    {(dynDocTypes || ['Aadhaar', 'Gst Registration Certificate', 'Indiamart Pns Calls', 'Ivr', 'Non Discloser Agreement', 'Pan', 'Other']).map(dt => (
                      <SelectItem key={dt} value={dt}>{dt}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="font-bold">Document <span className="text-red-500">*</span></Label>
                <Input type="file" onChange={(e) => setDocFile(e.target.files[0])} className="bg-white" />
              </div>
              <Button 
                className="bg-blue-600 hover:bg-blue-700 md:col-span-2 w-fit"
                disabled={addDocumentMutation.isPending}
                onClick={() => {
                  if (!docType || !docFile) {
                    toast({ title: "Required", description: "Please select type and file", variant: "destructive" });
                    return;
                  }
                  addDocumentMutation.mutate({
                    id: selectedLead._id,
                    docType,
                    file: docFile
                  });
                }}
              >
                {addDocumentMutation.isPending ? (
                  <span className="flex items-center gap-2">
                    <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Uploading...
                  </span>
                ) : 'Save Document'}
              </Button>
            </div>

            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-100 border-b">
                  <tr>
                    <th className="px-4 py-2 text-left">Type</th>
                    <th className="px-4 py-2 text-left">Uploaded On</th>
                    <th className="px-4 py-2 text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedLead?.documents?.length > 0 ? (
                    selectedLead.documents.map((doc, idx) => (
                      <tr key={idx} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="px-4 py-2 font-medium">{doc.type}</td>
                        <td className="px-4 py-2 text-gray-500">{new Date(doc.uploadedAt).toLocaleString()}</td>
                        <td className="px-4 py-2 text-center">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-blue-600"
                            title="Download document"
                            onClick={() => {
                              if (!doc.url || doc.url === '#') {
                                toast({ title: 'Not Available', description: 'Yeh document purana hai aur download ke liye available nahi hai. Naya document upload karein.', variant: 'destructive' });
                                return;
                              }
                              // Normalize URL — strip full origin if present, keep only /uploads/... path
                              let relativeUrl = doc.url;
                              try {
                                const parsed = new URL(doc.url);
                                relativeUrl = parsed.pathname;
                              } catch {
                                // Already a relative path like /uploads/...
                              }
                              // Static files are served without auth — use direct anchor download
                              const a = document.createElement('a');
                              a.href = relativeUrl;
                              a.download = doc.name || `document-${doc.type}`;
                              a.target = '_blank';
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                            }}
                          >
                            <FileDown className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-gray-400">No records found!</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Contact Person Modal */}
      <Dialog open={isAddContactModalOpen} onOpenChange={setIsAddContactModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Add Contact Person</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <div className="space-y-2">
              <Label className="font-bold">Contact Person <span className="text-red-500">*</span></Label>
              <Input 
                placeholder="Contact Person" 
                value={contactFormData.contactPerson}
                onChange={(e) => setContactFormData(p => ({ ...p, contactPerson: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold">Designation</Label>
              <Input 
                placeholder="Designation" 
                value={contactFormData.designation}
                onChange={(e) => setContactFormData(p => ({ ...p, designation: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold">Department <span className="text-red-500">*</span></Label>
              <Input 
                placeholder="Department" 
                value={contactFormData.department}
                onChange={(e) => setContactFormData(p => ({ ...p, department: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold">Email <span className="text-red-500">*</span></Label>
              <Input 
                placeholder="Email" 
                value={contactFormData.email}
                onChange={(e) => setContactFormData(p => ({ ...p, email: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold">Mobile <span className="text-red-500">*</span></Label>
              <Input 
                placeholder="Mobile" 
                value={contactFormData.mobile}
                onChange={(e) => setContactFormData(p => ({ ...p, mobile: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold">Alt. Email</Label>
              <Input 
                placeholder="Alt. Email" 
                value={contactFormData.alternateEmail}
                onChange={(e) => setContactFormData(p => ({ ...p, alternateEmail: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold">Alt. Mobile</Label>
              <Input 
                placeholder="Alt. Mobile" 
                value={contactFormData.alternateMobile}
                onChange={(e) => setContactFormData(p => ({ ...p, alternateMobile: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold">Address</Label>
              <Input 
                placeholder="Address" 
                value={contactFormData.address}
                onChange={(e) => setContactFormData(p => ({ ...p, address: e.target.value }))}
              />
            </div>
            {/* F3 (19 Dec 2026): Country → State → City from lists, as Add Lead (the country was India / USA only) */}
            <LocationPicker country={contactFormData.country} state={contactFormData.state} city={contactFormData.city}
              labelClass="font-bold" wrapClass="space-y-2" onChange={(p) => setContactFormData((f) => ({ ...f, ...p }))} />
            <div className="space-y-2">
              <Label className="font-bold">PIN / ZIP Code</Label>
              <Input 
                placeholder="Zip Code" 
                value={contactFormData.pincode}
                onChange={(e) => setContactFormData(p => ({ ...p, pincode: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold">GST Number</Label>
              <Input 
                placeholder="GST Number" 
                value={contactFormData.gstNumber}
                onChange={(e) => setContactFormData(p => ({ ...p, gstNumber: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold">Date of Birth</Label>
              <Input 
                type="date" 
                value={contactFormData.dob}
                onChange={(e) => setContactFormData(p => ({ ...p, dob: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold">Marriage Anniversary</Label>
              <Input 
                type="date" 
                value={contactFormData.anniversary}
                onChange={(e) => setContactFormData(p => ({ ...p, anniversary: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <Button variant="outline" onClick={() => setIsAddContactModalOpen(false)}>Cancel</Button>
            <Button 
              className="bg-blue-600 hover:bg-blue-700"
              onClick={() => {
                if (!contactFormData.contactPerson || !contactFormData.department || !contactFormData.email || !contactFormData.mobile) {
                  toast({ title: "Required", description: "Please fill all mandatory fields (*)", variant: "destructive" });
                  return;
                }
                updateLeadMutation.mutate({
                  id: selectedLead._id,
                  data: { contacts: [...(selectedLead.contacts || []), trimLocation(contactFormData)] } // F3: trimmed
                });
                setIsAddContactModalOpen(false);
                setContactFormData({
                  contactPerson: '', designation: '', department: '', email: '', mobile: '', alternateEmail: '', alternateMobile: '', address: '', country: 'India', state: '', city: '', pincode: '', gstNumber: '', dob: '', anniversary: ''
                });
              }}
            >
              Save Contact
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Change Buyer Type Modal */}
      <Dialog open={isBuyerTypeModalOpen} onOpenChange={setIsBuyerTypeModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Change Buyer Type</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="font-bold">Select Buyer Type</Label>
              <Select 
                value={selectedLead?.customerType || ''} 
                onValueChange={(val) => {
                  updateLeadMutation.mutate({
                    id: selectedLead._id,
                    data: { customerType: val }
                  });
                  setIsBuyerTypeModalOpen(false);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="-- Select Type --" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Dealer">Dealer</SelectItem>
                  <SelectItem value="Customer">Customer</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setIsBuyerTypeModalOpen(false)}>Cancel</Button>
            <Button className="bg-blue-600 hover:bg-blue-700">Update</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Recordings Modal */}
      <Dialog open={isRecordingModalOpen} onOpenChange={setIsRecordingModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Mic className="h-5 w-5 text-blue-600" />
                Call Logs & Recordings
              </span>
              {selectedLead && (
                <span className="text-xs text-gray-500 font-normal">
                  Lead: #{selectedLead.leadCode} ({selectedLead.contactPerson})
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              {realMobile(selectedLead?.mobile)
                ? <>View Acefone IVR calls linked with this lead's mobile number ({realMobile(selectedLead?.mobile)}).</>
                : <>This lead has no number, so no IVR calls are linked to it.</>}
            </DialogDescription>
          </DialogHeader>

          {callLogsLoading ? (
            <div className="py-12 text-center space-y-4">
              <RefreshCw className="h-8 w-8 mx-auto text-blue-500 animate-spin" />
              <p className="text-sm text-gray-500">Fetching call logs...</p>
            </div>
          ) : callLogs.length === 0 ? (
            <div className="py-12 text-center space-y-4">
              <Volume2 className="h-12 w-12 mx-auto text-gray-300" />
              <p className="text-gray-500 font-medium">No Call Logs Found!</p>
              <p className="text-xs text-gray-400">Calls received or made through Acefone will show up here.</p>
            </div>
          ) : (
            <div className="max-h-[400px] overflow-y-auto pr-1 space-y-4 my-2">
              {callLogs.map((log) => (
                <div key={log._id} className="p-4 border rounded-xl bg-gray-50 hover:bg-gray-100/50 transition-colors border-gray-100 space-y-2">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2">
                      {log.direction === 'inbound' ? (
                        <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-100 font-medium rounded-full text-[10px] flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Inbound Call
                        </Badge>
                      ) : (
                        <Badge className="bg-blue-50 text-blue-700 border border-blue-100 font-medium rounded-full text-[10px] flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> Outbound Call
                        </Badge>
                      )}
                      <span className="text-xs text-gray-500">
                        {new Date(log.callDate || log.createdAt).toLocaleString('en-IN', {
                          day: '2-digit', month: 'short', year: 'numeric',
                          hour: '2-digit', minute: '2-digit'
                        })}
                      </span>
                    </div>
                    <Badge variant="outline" className={cn(
                      "font-semibold text-[10px] rounded-full",
                      log.status?.toLowerCase() === 'answered' ? "bg-green-50 text-green-700 border-green-200" : "bg-red-50 text-red-700 border-red-200"
                    )}>
                      {log.status || 'Completed'}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-gray-600 pt-1">
                    <div>
                      <span className="text-gray-400">Agent:</span> <span className="font-medium">{log.agentName || 'System'}</span>
                    </div>
                    <div>
                      <span className="text-gray-400">Duration:</span> <span className="font-medium">{Math.floor(log.callDuration / 60)}m {Math.round(log.callDuration % 60)}s</span>
                    </div>
                  </div>

                  {log.recordingUrl ? (
                    <div className="pt-2">
                      <p className="text-[10px] text-gray-400 mb-1 flex items-center gap-1">
                        <Play className="h-3 w-3 text-blue-500" /> Play Recording
                      </p>
                      <audio src={log.recordingUrl} controls className="w-full h-8 rounded bg-white" />
                    </div>
                  ) : (
                    <p className="text-[10px] text-gray-400 italic pt-1">No recording file for this call.</p>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end mt-4">
            <Button onClick={() => setIsRecordingModalOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Dialpad Modal ─────────────────────────────────── */}
      <Dialog open={isDialpadOpen} onOpenChange={(open) => { setIsDialpadOpen(open); if (!open) setDialpadInput(''); }}>
        <DialogContent className="max-w-xs p-0 overflow-hidden rounded-2xl shadow-2xl">
          <DialogTitle className="sr-only">Dialpad</DialogTitle>

          {/* Header — contact info */}
          <div className="bg-gradient-to-b from-blue-600 to-blue-700 px-5 pt-5 pb-4 text-white text-center">
            <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center mx-auto mb-2">
              <Phone className="h-5 w-5 text-white" />
            </div>
            <p className="font-bold text-base leading-tight">{dialpadLead?.contactPerson || 'Unknown'}</p>
            <p className="text-blue-200 text-xs mt-0.5">{dialpadLead?.companyName}</p>
            {/* IVR mode badge */}
            {apiSettings?.ivr?.enabled && (
              <span className="inline-block mt-1.5 bg-emerald-500/30 text-emerald-100 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                📞 Acefone Click-to-Call
              </span>
            )}
            {/* Editable number display */}
            <div className="mt-3 bg-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-lg font-mono tracking-widest flex-1 text-center">{dialpadInput || '—'}</span>
              {dialpadInput.length > 0 && (
                <button
                  onClick={() => setDialpadInput(prev => prev.slice(0, -1))}
                  className="text-white/70 hover:text-white transition-colors"
                >
                  ⌫
                </button>
              )}
            </div>
          </div>

          {/* Dialpad keys */}
          <div className="bg-white px-4 pt-3 pb-2">
            <div className="grid grid-cols-3 gap-2">
              {[
                ['1', ''], ['2', 'ABC'], ['3', 'DEF'],
                ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
                ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'],
                ['*', ''], ['0', '+'], ['#', ''],
              ].map(([digit, sub]) => (
                <button
                  key={digit}
                  onClick={() => setDialpadInput(prev => (prev + digit).slice(0, 15))}
                  className="flex flex-col items-center justify-center h-14 rounded-xl bg-gray-50 hover:bg-blue-50 active:bg-blue-100 transition-colors border border-gray-100"
                >
                  <span className="text-lg font-semibold text-gray-800 leading-none">{digit}</span>
                  {sub && <span className="text-[9px] text-gray-400 mt-0.5 tracking-widest">{sub}</span>}
                </button>
              ))}
            </div>
          </div>

          {/* Call / Close */}
          <div className="px-4 pb-4 bg-white flex items-center gap-3">
            <button
              onClick={() => { setIsDialpadOpen(false); setDialpadInput(''); }}
              className="flex-1 h-12 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 font-semibold text-sm transition-colors"
            >
              Cancel
            </button>

            {apiSettings?.ivr?.enabled ? (
              /* ── Acefone Click-to-Call ── */
              <button
                className="flex-1 h-12 rounded-full bg-emerald-500 hover:bg-emerald-600 flex items-center justify-center gap-2 text-white font-semibold text-sm transition-colors disabled:opacity-60"
                disabled={!dialpadInput}
                onClick={async () => {
                  try {
                    await leadApi.clickToCall(dialpadInput);
                    toast({ title: "📞 Call Initiated", description: "Aapke phone pe pehle ring aayegi, phir customer se connect hoga." });
                    setIsDialpadOpen(false);
                  } catch (err) {
                    toast({ title: "Call Failed", description: err?.message || "Acefone se call nahi ho paya.", variant: "destructive" });
                  }
                }}
              >
                <Phone className="h-4 w-4" />
                Call via IVR
              </button>
            ) : (
              /* ── Normal tel: link ── */
              <a
                href={`tel:${dialpadInput}`}
                className="flex-1 h-12 rounded-full bg-green-500 hover:bg-green-600 flex items-center justify-center gap-2 text-white font-semibold text-sm transition-colors"
                onClick={() => setTimeout(() => setIsDialpadOpen(false), 300)}
              >
                <Phone className="h-4 w-4" />
                Call
              </a>
            )}
          </div>

          {/* Info line */}
          {!apiSettings?.ivr?.enabled && (
            <p className="text-center text-[10px] text-gray-400 pb-3 -mt-1">
              Acefone IVR enable karo desktop calling ke liye
            </p>
          )}
        </DialogContent>
      </Dialog>

      {/* ─── Meeting Attempts Modal ──────────────────────────────── */}
      <Dialog open={isMeetingAttemptsOpen} onOpenChange={(o) => { if (!o) { setIsMeetingAttemptsOpen(false); setMeetingAttemptsLead(null); } }}>
        <DialogContent className="max-w-lg p-0 overflow-hidden rounded-xl border border-gray-100 shadow-xl">
          {/* Header */}
          <div className="px-6 py-4 border-b flex justify-between items-center bg-white sticky top-0 z-10">
            <DialogTitle className="text-lg font-bold text-gray-800 flex items-center gap-2">
              <Handshake className="h-5 w-5 text-blue-600" />
              Meeting Attempts — {meetingAttemptsLead?.contactPerson || meetingAttemptsLead?.companyName || ''}
            </DialogTitle>
            <button
              onClick={() => { setIsMeetingAttemptsOpen(false); setMeetingAttemptsLead(null); }}
              className="hover:bg-gray-100 p-1.5 rounded-full transition-colors text-gray-400"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
            {leadMeetingsLoading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-24 bg-gray-100 rounded-lg" />
                <div className="h-16 bg-gray-100 rounded-lg" />
              </div>
            ) : (
              <>
                {/* ── Current (pending) meeting: add notes → mark Done ── */}
                {pendingMeeting ? (
                  <div className="border border-blue-200 bg-blue-50/50 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <Badge className="bg-blue-100 text-blue-800 border-blue-200 font-bold">Scheduled</Badge>
                      <span className="text-xs text-gray-500">
                        {pendingMeeting.meetingType === 'Online' ? '🌐 Online' : '🏢 Visit'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-700">
                      <span><strong>Date:</strong> {pendingMeeting.meetingDate ? new Date(pendingMeeting.meetingDate).toLocaleDateString('en-IN') : 'N/A'}</span>
                      <span><strong>Time:</strong> {pendingMeeting.startTime}{pendingMeeting.endTime ? ` – ${pendingMeeting.endTime}` : ''}</span>
                      <span><strong>With:</strong> {pendingMeeting.meetingWith || 'N/A'}</span>
                      <span><strong>Assigned:</strong> {pendingMeeting.assignedTo?.fullName || pendingMeeting.assignedTo?.username || 'N/A'}</span>
                      {pendingMeeting.meetingType === 'Online'
                        ? <span className="col-span-2 truncate"><strong>URL:</strong> {pendingMeeting.onlineMeetingUrl || 'N/A'}</span>
                        : <span className="col-span-2"><strong>Venue:</strong> {pendingMeeting.venue || 'N/A'}</span>}
                      {pendingMeeting.remarks && <span className="col-span-2"><strong>Remarks:</strong> {pendingMeeting.remarks}</span>}
                    </div>

                    <div className="pt-1 space-y-2">
                      <Label className="text-xs font-semibold text-gray-600 uppercase tracking-wider">Meeting Notes *</Label>
                      <textarea
                        rows={3}
                        value={attemptNote}
                        onChange={(e) => setAttemptNote(e.target.value)}
                        placeholder="Meeting kaisi rahi? Kya discuss hua, next step kya hai..."
                        className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-400 resize-y bg-white"
                      />
                      <Button
                        className="w-full bg-green-600 hover:bg-green-700 font-bold"
                        disabled={!attemptNote.trim() || completeMeetingMutation.isPending}
                        onClick={() => completeMeetingMutation.mutate({
                          leadId: meetingAttemptsLead._id,
                          meetingId: pendingMeeting._id,
                          note: attemptNote.trim()
                        })}
                      >
                        {completeMeetingMutation.isPending ? 'Saving...' : (
                          <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4" /> Save Notes & Mark Done</span>
                        )}
                      </Button>
                    </div>
                  </div>
                ) : (
                  /* ── No pending meeting → schedule a new one ── */
                  <div className="border border-dashed border-gray-300 rounded-xl p-6 text-center space-y-3">
                    <Handshake className="h-8 w-8 text-gray-300 mx-auto" />
                    <p className="text-sm text-gray-500">
                      {doneMeetings.length > 0 ? 'Last meeting is done — schedule the next one.' : 'No meeting scheduled for this lead yet.'}
                    </p>
                    <Button
                      className="bg-blue-600 hover:bg-blue-700 font-bold"
                      onClick={() => {
                        const l = meetingAttemptsLead;
                        setIsMeetingAttemptsOpen(false);
                        setMeetingAttemptsLead(null);
                        handleOpenMeetingModal(l);
                      }}
                    >
                      <Plus className="h-4 w-4 mr-1" /> Schedule New Meeting
                    </Button>
                  </div>
                )}

                {/* ── Done meetings history (record hamesha dikhta rahe) ── */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5" /> Past Meetings ({doneMeetings.length})
                  </h4>
                  {doneMeetings.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">No completed meetings yet.</p>
                  ) : (
                    doneMeetings.map((m) => (
                      <div key={m._id} className="border border-green-100 bg-green-50/40 rounded-lg p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Badge className="bg-green-100 text-green-800 border-green-200 text-[10px] font-bold">✓ Done</Badge>
                          <span className="text-[11px] text-gray-500">
                            {m.meetingDate ? new Date(m.meetingDate).toLocaleDateString('en-IN') : 'N/A'} · {m.startTime}
                            {m.meetingType === 'Online' ? ' · Online' : ' · Visit'}
                          </span>
                        </div>
                        {(m.venue || m.onlineMeetingUrl) && (
                          <p className="text-[11px] text-gray-500 truncate">
                            {m.meetingType === 'Online' ? `URL: ${m.onlineMeetingUrl}` : `Venue: ${m.venue}`}
                          </p>
                        )}
                        <p className="text-xs text-gray-700 bg-white border border-gray-100 rounded p-2 whitespace-pre-wrap">
                          {m.attemptNote || '—'}
                        </p>
                        <p className="text-[10px] text-gray-400">
                          Done on {m.completedAt ? formatNoteDate(m.completedAt) : 'N/A'}
                          {m.completedBy ? ` by ${m.completedBy.fullName || m.completedBy.username}` : ''}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Send Email Modal ──────────────────────────────── */}
      <SendEmailModal
        open={isEmailModalOpen}
        onOpenChange={setIsEmailModalOpen}
        to={emailModalLead?.email}
        department="SALES"
        defaultSubject={`Regarding your enquiry${emailModalLead?.leadCode ? ` — Lead #${emailModalLead.leadCode}` : ''}`}
        defaultMessage={`Dear ${emailModalLead?.contactPerson || emailModalLead?.companyName || ''},\n\n`}
        refModel="Lead"
        refId={emailModalLead?._id}
      />

      {/* ─── Schedule Meeting Modal ──────────────────────────────── */}
      <Dialog open={isMeetingModalOpen} onOpenChange={setIsMeetingModalOpen}>
        <DialogContent className="max-w-lg p-0 overflow-hidden rounded-xl border border-gray-100 shadow-xl">
          {/* Header */}
          <div className="px-6 py-4 border-b flex justify-between items-center bg-white sticky top-0 z-10">
            <DialogTitle className="text-lg font-bold text-gray-800 flex items-center gap-2">
              <Handshake className="h-5 w-5 text-purple-600" />
              {existingMeetingRef.current ? 'Update Meeting' : 'Schedule New Meeting'}
            </DialogTitle>
            <button
              onClick={() => setIsMeetingModalOpen(false)}
              className="hover:bg-gray-100 p-1.5 rounded-full transition-colors text-gray-400"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
            {meetingFetching ? (
              // Skeleton loader — only on first fetch (cached after that)
              <div className="space-y-4 animate-pulse">
                <div className="h-8 bg-gray-100 rounded-md w-1/2" />
                <div className="h-10 bg-gray-100 rounded-md" />
                <div className="grid grid-cols-2 gap-3">
                  <div className="h-10 bg-gray-100 rounded-md" />
                  <div className="h-10 bg-gray-100 rounded-md" />
                </div>
                <div className="h-10 bg-gray-100 rounded-md" />
                <div className="h-10 bg-gray-100 rounded-md" />
                <div className="h-10 bg-gray-100 rounded-md" />
                <div className="h-10 bg-gray-100 rounded-md" />
              </div>
            ) : (
            <>
                {/* Meeting Type Tabs */}
                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Website</Label>
                  <div className="flex gap-2 mt-1">
                    <button
                      onClick={() => setMeetingFormData(p => ({ ...p, meetingType: 'Visit' }))}
                      className={cn(
                        'px-5 py-1.5 rounded-md text-sm font-semibold border transition-all',
                        meetingFormData.meetingType === 'Visit'
                          ? 'bg-blue-600 text-white border-blue-600 shadow'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-blue-400'
                      )}
                    >
                      Visit
                    </button>
                    <button
                      onClick={() => setMeetingFormData(p => ({ ...p, meetingType: 'Online' }))}
                      className={cn(
                        'px-5 py-1.5 rounded-md text-sm font-semibold border transition-all',
                        meetingFormData.meetingType === 'Online'
                          ? 'bg-blue-600 text-white border-blue-600 shadow'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-blue-400'
                      )}
                    >
                      Online
                    </button>
                  </div>
                </div>

                {/* Meeting Date */}
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-gray-700">Meeting Date</Label>
                  <div
                    className="relative w-full border border-gray-300 rounded-md px-3 py-2 text-sm cursor-pointer hover:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500"
                    onClick={() => document.getElementById('meeting-date-picker').showPicker?.()}
                  >
                    <span className={meetingFormData.meetingDate ? 'text-gray-700' : 'text-gray-400'}>
                      {meetingFormData.meetingDate
                        ? (() => { const [y,m,d] = meetingFormData.meetingDate.split('-'); return `${d}-${m}-${y}`; })()
                        : 'dd-mm-yyyy'}
                    </span>
                    <Calendar className="absolute right-3 top-2.5 h-4 w-4 text-gray-400 pointer-events-none" />
                    <input
                      id="meeting-date-picker"
                      type="date"
                      className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                      value={meetingFormData.meetingDate}
                      onChange={(e) => setMeetingFormData(p => ({ ...p, meetingDate: e.target.value }))}
                    />
                  </div>
                </div>

                {/* Start Time / End Time */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-gray-700">Start Time</Label>
                    <div
                      className="relative w-full border border-gray-300 rounded-md px-3 py-2 text-sm cursor-pointer hover:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500"
                      onClick={() => document.getElementById('meeting-start-time').showPicker?.()}
                    >
                      <span className={meetingFormData.startTime ? 'text-gray-700' : 'text-gray-400'}>
                        {meetingFormData.startTime || '--:--'}
                      </span>
                      <input
                        id="meeting-start-time"
                        type="time"
                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                        value={meetingFormData.startTime}
                        onChange={(e) => setMeetingFormData(p => ({ ...p, startTime: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-gray-700">End Time</Label>
                    <div
                      className="relative w-full border border-gray-300 rounded-md px-3 py-2 text-sm cursor-pointer hover:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500"
                      onClick={() => document.getElementById('meeting-end-time').showPicker?.()}
                    >
                      <span className={meetingFormData.endTime ? 'text-gray-700' : 'text-gray-400'}>
                        {meetingFormData.endTime || '--:--'}
                      </span>
                      <input
                        id="meeting-end-time"
                        type="time"
                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                        value={meetingFormData.endTime}
                        onChange={(e) => setMeetingFormData(p => ({ ...p, endTime: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>

                {/* Meeting Assigned To (Sales Employee dropdown) */}
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-gray-700">Meeting Assigned To</Label>
                  <select
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-700 bg-white"
                    value={meetingFormData.assignedTo}
                    onChange={(e) => setMeetingFormData(p => ({ ...p, assignedTo: e.target.value }))}
                  >
                    <option value="">— Select Sales Employee —</option>
                    {(assignableUsers || []).map(u => (
                      <option key={u._id} value={u._id}>{u.fullName || u.username}</option>
                    ))}
                  </select>
                </div>

                {/* Meeting With (Contact Person — read only) */}
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-gray-700">Meeting With</Label>
                  <Input
                    value={meetingFormData.meetingWith}
                    readOnly
                    className="bg-gray-50 text-gray-700 border-gray-200"
                  />
                </div>

                {/* Purpose */}
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-gray-700">Purpose</Label>
                  <select
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-700 bg-white"
                    value={meetingFormData.purpose}
                    onChange={(e) => setMeetingFormData(p => ({ ...p, purpose: e.target.value }))}
                  >
                    <option value="Sales">Sales</option>
                  </select>
                </div>

                {/* Venue (Visit only) or Online Meeting URL (Online only) */}
                {meetingFormData.meetingType === 'Visit' ? (
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-gray-700">Venue</Label>
                    <Input
                      placeholder="Enter meeting venue / location"
                      value={meetingFormData.venue}
                      onChange={(e) => setMeetingFormData(p => ({ ...p, venue: e.target.value }))}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold text-gray-700">Online Meeting URL</Label>
                    <Input
                      placeholder="https://meet.google.com/... or Zoom link"
                      value={meetingFormData.onlineMeetingUrl}
                      onChange={(e) => setMeetingFormData(p => ({ ...p, onlineMeetingUrl: e.target.value }))}
                    />
                  </div>
                )}

                {/* Remarks */}
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-gray-700">Remarks</Label>
                  <textarea
                    className="w-full min-h-[72px] border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                    placeholder="Any additional notes..."
                    value={meetingFormData.remarks}
                    onChange={(e) => setMeetingFormData(p => ({ ...p, remarks: e.target.value }))}
                  />
                </div>

                {/* Send Invite on Email */}
                <div className="flex items-center gap-2.5 pt-1">
                  <input
                    type="checkbox"
                    id="sendInviteEmail"
                    checked={meetingFormData.sendInviteEmail}
                    onChange={(e) => setMeetingFormData(p => ({ ...p, sendInviteEmail: e.target.checked }))}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <label htmlFor="sendInviteEmail" className="text-sm text-gray-700 cursor-pointer">
                    Send Invite on Email
                    {meetingLead?.email && (
                      <span className="ml-1 text-xs text-gray-400">({meetingLead.email})</span>
                    )}
                  </label>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 pb-6 pt-3 bg-white border-t flex justify-end">
            <Button
              className="bg-blue-600 hover:bg-blue-700 px-8 py-2.5 text-sm font-bold rounded-lg shadow-md transition-all flex items-center gap-2"
              onClick={handleMeetingSubmit}
              disabled={saveMeetingMutation.isPending || meetingFetching}
            >
              {saveMeetingMutation.isPending ? (
                <>
                  <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {existingMeetingRef.current ? 'Updating...' : 'Saving...'}
                </>
              ) : existingMeetingRef.current ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Update
                </>
              ) : (
                <>
                  <Handshake className="h-4 w-4" />
                  Save
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* API Settings moved to Super Admin → API Settings page */}
      <Dialog open={isApiSettingsModalOpen} onOpenChange={setIsApiSettingsModalOpen}>
        <DialogContent className="max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-blue-600" />
              API Settings
            </DialogTitle>
          </DialogHeader>
          <div className="py-4 text-center space-y-3">
            <p className="text-gray-600 text-sm">
              API Settings (IndiaMART, Acefone IVR, Website Webhook) are now managed by <strong>Super Admin</strong>.
            </p>
            <p className="text-gray-500 text-xs">
              Super Admin → API Settings se API Key, Caller ID, aur IndiaMART Seller Mobile configure karein.
            </p>
          </div>
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setIsApiSettingsModalOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Expected Closure Date / Deal Value Modal */}
      <Dialog open={isClosureDealModalOpen} onOpenChange={setIsClosureDealModalOpen}>
        <DialogContent className="max-w-md p-0 overflow-hidden rounded-xl">
          {/* Modal Header */}
          <div className="px-6 py-4 border-b">
            <DialogTitle className="text-lg font-bold text-gray-800">
              Expected Closure Date / Deal Value
            </DialogTitle>
          </div>

          {/* Modal Body */}
          <div className="px-6 py-5 space-y-5">
            {/* Closure Date */}
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-gray-700">Closure Date</Label>
              <input
                type="date"
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-700"
                value={closureDealFormData.closureDate}
                onChange={(e) =>
                  setClosureDealFormData((prev) => ({ ...prev, closureDate: e.target.value }))
                }
              />
            </div>

            {/* Deal Value */}
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-gray-700">Deal Value</Label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  placeholder="Enter Deal Value"
                  className="flex-1"
                  value={closureDealFormData.dealValue}
                  onChange={(e) =>
                    setClosureDealFormData((prev) => ({ ...prev, dealValue: e.target.value }))
                  }
                />
                <Select
                  value={closureDealFormData.currency}
                  onValueChange={(val) =>
                    setClosureDealFormData((prev) => ({ ...prev, currency: val }))
                  }
                >
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INR">INR</SelectItem>
                    <SelectItem value="USD">USD</SelectItem>
                    <SelectItem value="EUR">EUR</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-6 pb-5">
            <Button
              className="w-full bg-blue-600 hover:bg-blue-700 py-2.5 text-sm font-semibold"
              onClick={handleSaveClosureDeal}
              disabled={updateLeadMutation.isPending}
            >
              {updateLeadMutation.isPending ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Change Status Modal */}
      <Dialog open={isStatusModalOpen} onOpenChange={setIsStatusModalOpen}>
        <DialogContent className="max-w-md p-0 overflow-hidden rounded-xl border border-gray-100 shadow-xl">
          <div className="px-6 py-4 border-b flex justify-between items-center bg-white sticky top-0 z-10">
            <DialogTitle className="text-lg font-bold text-gray-800">
              Change status
            </DialogTitle>
            <button onClick={() => setIsStatusModalOpen(false)} className="hover:bg-gray-100 p-1.5 rounded-full transition-colors text-gray-400">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
            {STATUSES.map((statusOption) => (
              <div 
                key={statusOption} 
                className="flex items-center gap-3 py-1 cursor-pointer"
                onClick={() => setSelectedStatus(statusOption)}
              >
                <input
                  type="radio"
                  id={`status-${statusOption}`}
                  name="leadStatus"
                  value={statusOption}
                  checked={selectedStatus === statusOption}
                  onChange={() => setSelectedStatus(statusOption)}
                  className="h-4.5 w-4.5 text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                />
                <label 
                  htmlFor={`status-${statusOption}`} 
                  className="text-sm font-semibold text-gray-700 cursor-pointer flex-1"
                >
                  {statusOption}
                </label>
              </div>
            ))}
          </div>

          <div className="px-6 pb-6 pt-2 bg-white flex justify-end">
            <Button
              className="bg-blue-600 hover:bg-blue-700 px-8 py-2.5 text-sm font-bold rounded-lg shadow-md transition-all"
              onClick={handleStatusSubmit}
              disabled={updateLeadMutation.isPending}
            >
              {updateLeadMutation.isPending ? 'Submitting...' : 'Submit'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Change Stage Modal */}
      <Dialog open={isStageModalOpen} onOpenChange={setIsStageModalOpen}>
        {/* 26 Dec 2026: on a low screen the stage list gets shorter (it scrolls), so Submit is always in view. */}
        <DialogContent className="max-w-md max-h-[94vh] flex flex-col p-0 overflow-hidden rounded-xl border border-gray-100 shadow-xl">
          <div className="px-6 py-4 border-b flex justify-between items-center bg-white sticky top-0 z-10">
            <DialogTitle className="text-lg font-bold text-gray-800">
              Change Stage
            </DialogTitle>
            <button onClick={() => setIsStageModalOpen(false)} className="hover:bg-gray-100 p-1.5 rounded-full transition-colors text-gray-400">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="p-6 space-y-4 max-h-[60vh] min-h-0 overflow-y-auto scrollbar-thin">
            {(dynStages || STAGES).map((stageOption) => (
              <div 
                key={stageOption} 
                className="flex items-center gap-3 py-1 cursor-pointer"
                onClick={() => setSelectedStage(stageOption)}
              >
                <input
                  type="radio"
                  id={`stage-${stageOption}`}
                  name="leadStage"
                  value={stageOption}
                  checked={selectedStage === stageOption}
                  onChange={() => setSelectedStage(stageOption)}
                  className="h-4.5 w-4.5 text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                />
                <label 
                  htmlFor={`stage-${stageOption}`} 
                  className="text-sm font-semibold text-gray-700 cursor-pointer flex-1"
                >
                  {stageOption}
                </label>
              </div>
            ))}
          </div>

          {stageAsksLabel() && (
            <div className="px-6 py-3 border-t border-gray-100 bg-amber-50/50">
              <p className="mb-2 text-sm font-semibold text-gray-700">How is this lead? <span className="font-normal text-gray-500">(asked once)</span></p>
              <div className="flex gap-2">
                {['Hot', 'Warm', 'Cold'].map((l) => (
                  <button key={l} type="button" aria-pressed={stageLabel === l} onClick={() => setStageLabel(l)}
                    className={cn("flex-1 rounded-lg border px-3 py-2 text-sm font-semibold", stageLabel === l ? "border-blue-600 bg-blue-600 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50")}>{l}</button>
                ))}
              </div>
            </div>
          )}

          {stageAsksFollowUp() && (
            <div className="px-6 py-3 border-t border-gray-100 bg-blue-50/50">
              <label htmlFor="stage-follow-up" className="block text-sm font-semibold text-gray-700">Next follow-up date</label>
              <Input id="stage-follow-up" type="date" min={todayIndia()} value={stageFollowUp} onChange={(e) => setStageFollowUp(e.target.value)} className="mt-1.5 h-9 bg-white" />
              {stageFollowUp && stageFollowUp < todayIndia()
                ? <p className="mt-1 text-xs text-red-600">Pick today or a later day.</p>
                : !stageFollowUp && <p className="mt-1 text-xs text-gray-500">{stageLead.nextFollowUpDate && indiaDay(stageLead.nextFollowUpDate) < todayIndia()
                  ? `The old date (${new Date(stageLead.nextFollowUpDate).toLocaleDateString()}) has passed. Pick the next one.`
                  : 'Pick when to follow up next.'}</p>}
            </div>
          )}

          <div className="px-6 pb-6 pt-2 bg-white flex justify-end">
            <Button
              className="bg-blue-600 hover:bg-blue-700 px-8 py-2.5 text-sm font-bold rounded-lg shadow-md transition-all"
              onClick={handleStageSubmit}
              disabled={updateLeadMutation.isPending || !selectedStage || (stageAsksLabel() && !stageLabel) || stageFollowUpMissing()}
            >
              {updateLeadMutation.isPending ? 'Submitting...' : 'Submit'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Disqualify Lead Modal */}
      {/* Feature 47: Mark as Lost / Nurture / Reopen (was Disqualify), reassign reason, qualification */}
      <LeadResultDialog lead={disqualifyLead} open={isDisqualifyModalOpen} onClose={() => setIsDisqualifyModalOpen(false)} reasons={RESULT_REASONS} role={user?.role} />
      <ReassignDialog open={!!reassign} toName={reassign?.toName} busy={updateLeadMutation.isPending} onClose={() => setReassign(null)}
        onSave={(reason) => updateLeadMutation.mutate({ id: reassign.lead._id, data: { assignedTo: reassign.to, assignReason: reason } }, { onSuccess: () => { toast({ title: 'Assigned', description: 'Lead moved' }); setReassign(null); } })} />
      <MaterialWindow lead={materialLead} open={!!materialLead} onClose={() => setMaterialLead(null)} />
      <QualificationDialog lead={qualLead} open={!!qualLead} onClose={() => setQualLead(null)} industries={discipline?.settings?.industries || []} />

      {/* Notes Modal */}
      <Dialog open={isNotesModalOpen} onOpenChange={setIsNotesModalOpen}>
        <DialogContent className="max-w-xl p-0 overflow-hidden rounded-xl border border-gray-100 shadow-xl">
          <div className="px-6 py-4 border-b flex justify-between items-center bg-white sticky top-0 z-10">
            <DialogTitle className="text-lg font-bold text-gray-800">
              Notes List
            </DialogTitle>
            <button onClick={() => setIsNotesModalOpen(false)} className="hover:bg-gray-100 p-1.5 rounded-full transition-colors text-gray-400">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="p-6 space-y-4 max-h-[50vh] overflow-y-auto bg-gray-50/50">
            {notesLead?.notes && notesLead.notes.length > 0 ? (
              notesLead.notes.map((note, index) => (
                <div key={index} className="bg-white p-4 rounded-lg border border-gray-100 shadow-sm relative">
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-xs font-bold text-gray-800">{note.userName} wrote</span>
                    <span className="text-[10px] text-gray-400 font-semibold">{formatNoteDate(note.createdAt)}</span>
                  </div>
                  <p className="text-sm text-blue-600 font-medium whitespace-pre-wrap leading-relaxed">
                    {note.content}
                  </p>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-gray-400 text-sm">
                No notes added yet.
              </div>
            )}
          </div>

          <div className="p-6 border-t bg-white space-y-3">
            <textarea
              className="w-full min-h-[90px] border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
              placeholder="Enter new note content here..."
              value={newNoteContent}
              onChange={(e) => setNewNoteContent(e.target.value)}
            />
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setIsNotesModalOpen(false)} className="px-5 py-2">
                Close
              </Button>
              <Button
                className="bg-[#00acc1] hover:bg-[#00838f] text-white font-semibold border-2 border-black px-6 py-2 rounded-md shadow-sm"
                onClick={handleNoteSubmit}
                disabled={updateLeadMutation.isPending}
              >
                {updateLeadMutation.isPending ? 'Adding...' : 'Add Note'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Lead History Modal */}
      <Dialog open={isHistoryModalOpen} onOpenChange={setIsHistoryModalOpen}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden rounded-xl border border-gray-100 shadow-xl">
          <div className="px-6 py-4 border-b flex justify-between items-center bg-white sticky top-0 z-10">
            <DialogTitle className="text-lg font-bold text-gray-800">
              Lead History for Lead ID: {historyLead?.leadCode} (Company: {historyLead?.companyName})
            </DialogTitle>
            <button onClick={() => setIsHistoryModalOpen(false)} className="hover:bg-gray-100 p-1.5 rounded-full transition-colors text-gray-400">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="px-6 py-3 border-b flex items-center gap-3 bg-gray-50/50">
            <Button
              variant={historyFilter === 'All' ? 'default' : 'outline'}
              size="sm"
              className={cn(
                "h-8 text-xs font-semibold px-3.5 py-1 rounded-md flex items-center gap-1.5",
                historyFilter === 'All' ? "bg-blue-600 text-white" : "bg-white text-gray-700 border-gray-200"
              )}
              onClick={() => setHistoryFilter('All')}
            >
              <Calendar className="h-3.5 w-3.5" />
              All
            </Button>
            <Button
              variant={historyFilter === 'MOM' ? 'default' : 'outline'}
              size="sm"
              className={cn(
                "h-8 text-xs font-semibold px-3.5 py-1 rounded-md flex items-center gap-1.5",
                historyFilter === 'MOM' ? "bg-blue-600 text-white" : "bg-white text-gray-700 border-gray-200"
              )}
              onClick={() => setHistoryFilter('MOM')}
            >
              <Edit className="h-3.5 w-3.5" />
              MOM
            </Button>
          </div>

          <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto bg-gray-50/30 scrollbar-thin">
            {historyLead?.history && historyLead.history.length > 0 ? (
              historyLead.history
                .filter(item => {
                  if (historyFilter === 'MOM') {
                    return item.action === 'Note Added';
                  }
                  return true;
                })
                .map((item, index) => (
                  <div key={index} className="bg-[#fffaf4] p-4 rounded-md border border-[#fed7aa] shadow-sm">
                    <h4 className="text-sm font-bold text-gray-800 mb-2">{item.action}</h4>
                    <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-gray-600 font-semibold mb-3">
                      <div><span className="font-bold text-gray-700">Date:</span> {formatHistoryDate(item.timestamp)}</div>
                      {/* 5 Dec 2026: a name when there's no user (lines from the old system). The "IP" shown here was a fixed made-up number on every line; no IP is recorded, so it's gone. */}
                      <div><span className="font-bold text-gray-700">Updated By:</span> {item.performedBy?.fullName || item.byName || 'System'}</div>
                      <div><span className="font-bold text-gray-700">Source:</span> {historyLead.source || 'Website'}</div>
                    </div>
                    <div className="text-xs text-gray-700 leading-relaxed font-semibold">
                      <span className="font-bold">Comment:</span> {item.notes}
                    </div>
                  </div>
                ))
            ) : (
              <div className="text-center py-12 text-gray-400 text-sm">
                No history logs found for this lead.
              </div>
            )}
          </div>

          <div className="px-6 py-4 border-t bg-white flex justify-end">
            <Button variant="outline" onClick={() => setIsHistoryModalOpen(false)} className="px-6">
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Go to Account: Document Upload Modal (Reused for Payment Check) ─────────────────────── */}
      <Dialog open={isGoToAccountModalOpen} onOpenChange={(open) => {
        if (!open) {
          setIsGoToAccountModalOpen(false);
          setGoToAccountLead(null);
          setGoToAccountFiles({ po: null, paymentProof: null, quotation: null });
          setGoToAccountPayment(EMPTY_GO_TO_ACCOUNT_PAYMENT);
        }
      }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="pb-2">
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <Stamp className="h-5 w-5 text-orange-600" />
              Request Payment Verification
            </DialogTitle>
            <DialogDescription className="text-gray-500 text-sm">
              Submit payment details and documents for{' '}
              <span className="font-semibold text-gray-700">{goToAccountLead?.companyName}</span>{' '}
              — your Company's Accounts team will verify before it's marked Paid.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-2">

            {/* ─── Left: Payment Details (was Accounts' "Add Payment") ─────── */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold text-gray-700 flex items-center gap-1.5 pb-2 border-b border-gray-100">
                <DollarSign className="h-4 w-4 text-emerald-600" />
                Payment Details
              </h4>

              <div className="space-y-1.5">
                <Label className="text-sm">Amount Received <span className="text-red-500">*</span></Label>
                <Input
                  type="number"
                  placeholder="Enter amount"
                  value={goToAccountPayment.amount}
                  onChange={(e) => setGoToAccountPayment(p => ({ ...p, amount: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm flex items-center gap-1"><Calendar className="h-4 w-4" />Payment Date <span className="text-red-500">*</span></Label>
                <Input
                  type="date"
                  value={goToAccountPayment.paymentDate}
                  onChange={(e) => setGoToAccountPayment(p => ({ ...p, paymentDate: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm flex items-center gap-1"><CreditCard className="h-4 w-4" />Payment Method <span className="text-red-500">*</span></Label>
                <Select
                  value={goToAccountPayment.paymentMethod}
                  onValueChange={(v) => setGoToAccountPayment(p => ({ ...p, paymentMethod: v, ...(v === 'Cash' ? { bankAccount: '' } : {}) }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Cash">Cash</SelectItem>
                    <SelectItem value="Cheque">Cheque</SelectItem>
                    <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                    <SelectItem value="UPI">UPI</SelectItem>
                    <SelectItem value="Card">Card</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {goToAccountPayment.paymentMethod !== 'Cash' && (
                <div className="space-y-1.5">
                  <Label className="text-sm">Bank Account <span className="text-red-500">*</span></Label>
                  <Select
                    value={goToAccountPayment.bankAccount}
                    onValueChange={(v) => setGoToAccountPayment(p => ({ ...p, bankAccount: v }))}
                  >
                    <SelectTrigger><SelectValue placeholder="Select bank account" /></SelectTrigger>
                    <SelectContent>
                      {goToAccountBankAccounts.length === 0 ? (
                        <SelectItem value="no-accounts" disabled>No bank accounts found</SelectItem>
                      ) : (
                        goToAccountBankAccounts.map((account) => (
                          <SelectItem key={account._id} value={account._id}>
                            {account.bankName ? `${account.bankName} — ` : ''}{account.accountName} ({account.accountNumber})
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-sm">
                  Transaction ID / Reference
                  {!['Cash', 'Cheque'].includes(goToAccountPayment.paymentMethod) && <span className="text-red-500 ml-1">*</span>}
                  {['Cash', 'Cheque'].includes(goToAccountPayment.paymentMethod) && <span className="text-gray-400 text-xs ml-1">(Optional)</span>}
                </Label>
                <Input
                  placeholder={['Cash', 'Cheque'].includes(goToAccountPayment.paymentMethod) ? 'Enter reference (optional)' : `Enter ${goToAccountPayment.paymentMethod} transaction ID`}
                  value={goToAccountPayment.transactionId}
                  onChange={(e) => setGoToAccountPayment(p => ({ ...p, transactionId: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm">Remarks</Label>
                <Textarea
                  rows={2}
                  placeholder="Enter any remarks"
                  value={goToAccountPayment.remarks}
                  onChange={(e) => setGoToAccountPayment(p => ({ ...p, remarks: e.target.value }))}
                />
              </div>
            </div>

            {/* ─── Right: Documents ──────────────────────────────────────── */}
            <div className="space-y-4">
              {/* Total Quotation Amount — read-only, from the sent quotation */}
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-gray-700">Total Quotation Amount</Label>
                <Input
                  disabled
                  className="bg-gray-100 border-gray-300 font-semibold text-gray-700"
                  value={`₹${Number(goToAccountLead?.quotationFinalAmount || goToAccountLead?.dealValue || 0).toLocaleString('en-IN')}`}
                />
              </div>

              {/* Quotation Upload — REQUIRED */}
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-purple-500" />
                  Quotation
                  <span className="text-[11px] font-bold text-red-500 ml-1">* Required</span>
                  <span className="text-xs font-normal text-gray-400 ml-1">PDF, Image, DOC</span>
                </Label>
                <div className={`border-2 border-dashed rounded-lg p-3 transition-colors ${
                  isLoadingQuotation
                    ? 'border-purple-200 bg-purple-50/50'
                    : goToAccountFiles.quotation
                    ? 'border-purple-400 bg-purple-50'
                    : 'border-red-200 hover:border-purple-400 bg-red-50/30'
                }`}>
                  {isLoadingQuotation ? (
                    <div className="flex items-center gap-2 text-sm text-purple-600">
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      <span>Loading quotation from records...</span>
                    </div>
                  ) : goToAccountFiles.quotation ? (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileDown className="h-4 w-4 text-purple-600" />
                        <span className="text-sm text-purple-700 font-medium truncate max-w-[180px]">{goToAccountFiles.quotation.name}</span>
                      </div>
                      <button onClick={() => setGoToAccountFiles(p => ({ ...p, quotation: null }))} className="text-gray-400 hover:text-red-500 transition-colors">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer flex items-center gap-2 text-sm text-gray-500">
                      <Upload className="h-4 w-4 text-purple-400" />
                      <span>Click to upload Quotation <span className="text-red-400 font-semibold">(required)</span></span>
                      <input
                        type="file"
                        className="hidden"
                        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => e.target.files?.[0] && setGoToAccountFiles(p => ({ ...p, quotation: e.target.files[0] }))}
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Advance Payment Amount — read-only, synced with the left column's Amount */}
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-gray-700">Advance Payment Amount</Label>
                <Input
                  disabled
                  className="bg-gray-100 border-gray-300 font-semibold text-gray-700"
                  value={`₹${Number(goToAccountPayment.amount || 0).toLocaleString('en-IN')}`}
                />
              </div>

              {/* Payment Proof Upload — required unless Payment Method is Cash */}
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-green-500" />
                  Payment Proof / Screenshot
                  {goToAccountPayment.paymentMethod === 'Cash' ? (
                    <span className="text-xs font-normal text-gray-400 ml-1">Optional for Cash</span>
                  ) : (
                    <span className="text-[11px] font-bold text-red-500 ml-1">* Required</span>
                  )}
                  <span className="text-xs font-normal text-gray-400 ml-1">Image, PDF</span>
                </Label>
                <div className={`border-2 border-dashed rounded-lg p-3 transition-colors ${
                  goToAccountFiles.paymentProof
                    ? 'border-green-400 bg-green-50'
                    : goToAccountPayment.paymentMethod === 'Cash'
                    ? 'border-gray-200 hover:border-green-300'
                    : 'border-red-200 hover:border-green-400 bg-red-50/30'
                }`}>
                  {goToAccountFiles.paymentProof ? (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileDown className="h-4 w-4 text-green-600" />
                        <span className="text-sm text-green-700 font-medium truncate max-w-[180px]">{goToAccountFiles.paymentProof.name}</span>
                      </div>
                      <button onClick={() => setGoToAccountFiles(p => ({ ...p, paymentProof: null }))} className="text-gray-400 hover:text-red-500 transition-colors">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer flex items-center gap-2 text-sm text-gray-500">
                      <Upload className="h-4 w-4 text-green-400" />
                      <span>
                        Click to upload Payment Proof{' '}
                        <span className={goToAccountPayment.paymentMethod === 'Cash' ? 'text-gray-400' : 'text-red-400 font-semibold'}>
                          ({goToAccountPayment.paymentMethod === 'Cash' ? 'optional' : 'required'})
                        </span>
                      </span>
                      <input
                        type="file"
                        className="hidden"
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => e.target.files?.[0] && setGoToAccountFiles(p => ({ ...p, paymentProof: e.target.files[0] }))}
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* PO Upload — OPTIONAL */}
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-blue-500" />
                  Purchase Order (PO)
                  <span className="text-[11px] font-normal text-gray-400 ml-1">Optional · PDF, Image, DOC</span>
                </Label>
                <div className={`border-2 border-dashed rounded-lg p-3 transition-colors ${
                  goToAccountFiles.po
                    ? 'border-blue-400 bg-blue-50'
                    : 'border-gray-200 hover:border-blue-300'
                }`}>
                  {goToAccountFiles.po ? (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileDown className="h-4 w-4 text-blue-600" />
                        <span className="text-sm text-blue-700 font-medium truncate max-w-[180px]">{goToAccountFiles.po.name}</span>
                      </div>
                      <button onClick={() => setGoToAccountFiles(p => ({ ...p, po: null }))} className="text-gray-400 hover:text-red-500 transition-colors">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer flex items-center gap-2 text-sm text-gray-500">
                      <Upload className="h-4 w-4" />
                      <span>Click to upload PO (optional)</span>
                      <input
                        type="file"
                        className="hidden"
                        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => e.target.files?.[0] && setGoToAccountFiles(p => ({ ...p, po: e.target.files[0] }))}
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-gray-500 bg-amber-50 rounded p-2 border border-amber-100 flex items-start gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-500 mt-0.5 flex-shrink-0" />
            <span>Quotation is always mandatory. Payment Proof is mandatory unless the payment method is Cash. PO is optional. Everything here goes to Accounts for verification only — nothing is posted to the ledger until they verify it.</span>
          </p>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button
              variant="outline"
              className="px-5"
              onClick={() => {
                setIsGoToAccountModalOpen(false);
                setGoToAccountLead(null);
                setGoToAccountFiles({ po: null, paymentProof: null, quotation: null });
                setGoToAccountPayment(EMPTY_GO_TO_ACCOUNT_PAYMENT);
              }}
            >
              Cancel
            </Button>
            <Button
              className="px-5 bg-blue-600 hover:bg-blue-700"
              onClick={handleGoToAccountSubmit}
              disabled={requestPaymentCheckMutation.isPending || uploadLeadDocsMutation.isPending || isLoadingQuotation}
            >
              {(requestPaymentCheckMutation.isPending || uploadLeadDocsMutation.isPending) ? (
                <span className="flex items-center gap-2">
                  <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {uploadLeadDocsMutation.isPending ? 'Uploading...' : 'Requesting...'}
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  Submit for Verification
                </span>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 📋 DEAL WON CHECKLIST DIALOG */}
      <Dialog open={isWonChecklistModalOpen} onOpenChange={setIsWonChecklistModalOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto rounded-xl shadow-2xl p-6">
          <DialogHeader className="pb-3 border-b">
            <DialogTitle className="text-xl font-bold flex items-center gap-2 text-green-700">
              <CheckCircle2 className="h-6 w-6 text-green-600" />
              Deal Won Checklist & Commitments
            </DialogTitle>
            <DialogDescription className="text-gray-500 text-sm mt-1">
              Please declare the commitments discussed with the customer. The Service team will verify each marked point.
              {salesChecklistConfig.length > 0 && (
                <span className="block mt-1 text-amber-700 font-medium">All points below must be confirmed before the deal can be marked Won.</span>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {salesChecklistConfig.length === 0 && (
              <p className="text-sm text-gray-400 italic">No checklist points configured yet.</p>
            )}
            {salesChecklistConfig.map((cfg, idx) => {
              const item = salesChecklist[cfg.key] || { checked: false, value: cfg.valueType === 'number' ? 0 : '' };
              const setItem = (patch) => setSalesChecklist(p => ({
                ...p,
                [cfg.key]: { ...(p[cfg.key] || item), ...patch }
              }));
              return (
                <div key={cfg.key} className={cfg.valueType === 'none'
                  ? "p-3 border rounded-lg bg-gray-50 hover:bg-gray-50/75 transition-all flex items-center gap-3"
                  : "p-3 border rounded-lg bg-gray-50 hover:bg-gray-50/75 transition-all space-y-2"}>
                  <div className={cfg.valueType === 'none' ? "flex items-center gap-3 flex-1" : "flex items-center gap-3"}>
                    <input
                      type="checkbox"
                      id={`chk-${cfg.key}`}
                      checked={item.checked}
                      onChange={(e) => setItem({ checked: e.target.checked })}
                      className="h-4.5 w-4.5 rounded border-gray-300 text-green-600 focus:ring-green-500"
                    />
                    <Label htmlFor={`chk-${cfg.key}`} className="font-semibold text-gray-800 cursor-pointer flex-1">
                      {idx + 1}. {cfg.label}
                      {!item.checked && <span className="text-[11px] font-bold text-red-500 ml-1.5">* Required</span>}
                    </Label>
                  </div>
                  {/* Feature 43 (2 Dec 2026): the warranty point is in months, pre-filled with the product's warranty
                      (set by the Company Admin). A different promise needs a reason and is marked for the service team. */}
                  {cfg.key === 'warranty' && item.checked && (() => {
                    const dw = dealWarranty || {};
                    const pw = dw.warranty;
                    const typeLabel = (t) => (t === 'Parts Only' ? 'Parts only' : t === 'Labor Only' ? 'Labour only' : 'Comprehensive');
                    const months = item.months ?? (pw ? pw.months : '');
                    const differs = pw && months !== '' && months != null && Number(months) !== pw.months;
                    return (
                      <div className="pl-7 space-y-2">
                        {dw.loading ? (
                          <p className="text-xs text-gray-400">Loading the product's warranty…</p>
                        ) : pw ? (
                          <p className="text-xs text-gray-600">
                            This product's warranty: <strong>{pw.months === 0 ? 'No warranty' : `${pw.months} months · ${typeLabel(pw.type)}`}</strong>
                            {pw.terms ? ` (${pw.terms})` : ''}{!pw.confirmed && <span className="text-gray-400"> (default, not set by the Company Admin)</span>}
                          </p>
                        ) : (
                          <p className="text-xs text-gray-600">This deal names no single product (e.g. a plant): each machine keeps its own product warranty. Type months only if you promised something else.</p>
                        )}
                        <div className="flex items-center gap-2">
                          <Input type="number" min={0} max={120} value={months} className="h-9 w-28 border-gray-300"
                            onChange={(e) => setItem({ months: e.target.value === '' ? '' : Math.max(0, Math.round(Number(e.target.value))) })} />
                          <span className="text-sm text-gray-600">months promised</span>
                        </div>
                        {(differs || (!pw && months !== '' && months != null)) && (
                          <div className="space-y-1">
                            {differs && <p className="text-xs font-medium text-amber-700">Different from the company's warranty ({pw.months} months). The service team will see this.</p>}
                            <Input value={item.reason || ''} onChange={(e) => setItem({ reason: e.target.value })} className="h-9 border-amber-300"
                              placeholder={differs ? 'Why? (required)' : 'Why? (optional)'} />
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  {cfg.key !== 'warranty' && cfg.valueType !== 'none' && item.checked && (
                    <div className="pl-7 space-y-1">
                      {cfg.valueLabel && <span className="text-xs text-gray-500">{cfg.valueLabel}</span>}
                      <Input
                        type="text"
                        inputMode={cfg.valueType === 'number' ? 'numeric' : undefined}
                        value={item.value}
                        onChange={(e) => {
                          if (cfg.valueType === 'number') {
                            const val = e.target.value.replace(/[^0-9]/g, "");
                            setItem({ value: val === "" ? "" : Number(val) });
                          } else {
                            setItem({ value: e.target.value });
                          }
                        }}
                        onFocus={(e) => {
                          if (cfg.valueType === 'number' && (e.target.value === "0" || e.target.value === 0)) {
                            setItem({ value: "" });
                          }
                        }}
                        onBlur={(e) => {
                          if (cfg.valueType === 'number' && e.target.value === "") {
                            setItem({ value: 0 });
                          }
                        }}
                        className="h-9 border-gray-300 focus:ring-green-500"
                        placeholder={cfg.valuePlaceholder || ''}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button
              variant="outline"
              onClick={() => {
                setIsWonChecklistModalOpen(false);
                setWonChecklistLead(null);
              }}
            >
              Cancel
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700 text-white font-medium"
              onClick={handleWonChecklistSubmit}
              disabled={markAsWonMutation.isPending || salesChecklistConfig.some(cfg => !salesChecklist[cfg.key]?.checked)}
              title={salesChecklistConfig.some(cfg => !salesChecklist[cfg.key]?.checked) ? 'Confirm every checklist point first' : undefined}
            >
              {markAsWonMutation.isPending ? 'Saving...' : 'Save & Mark as Won'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 📋 VIEW CHECKLIST STATUS DIALOG FOR SALES EMPLOYEE */}
      <Dialog open={isViewChecklistModalOpen} onOpenChange={setIsViewChecklistModalOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto rounded-xl p-6">
          <DialogHeader className="pb-3 border-b">
            <DialogTitle className="text-xl font-bold flex items-center gap-2 text-blue-700">
              <ShieldCheck className="h-6 w-6 text-blue-600" />
              Sales Commitments Verification Status
            </DialogTitle>
            <DialogDescription className="text-sm text-gray-500">
              Current verification status of commitments by the Service Team.
            </DialogDescription>
          </DialogHeader>

          {viewingChecklistLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
          ) : viewingChecklistOrder ? (() => {
            const checklist = viewingChecklistOrder.salesChecklist || {};
            const checklistConfig = salesChecklistConfig;

            return (
              <div className="space-y-4 py-3">
                {/* Service Verification Header info */}
                <div className="p-3 bg-blue-50 rounded-lg border border-blue-100 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-blue-500 font-bold uppercase tracking-wider">Service Verification Status</span>
                    <p className="font-bold text-sm text-blue-900 mt-0.5 capitalize">
                      {viewingChecklistOrder.serviceVerification?.status || 'Pending'}
                    </p>
                  </div>
                  <Badge className={cn(
                    "font-bold px-2 py-0.5 rounded text-xs text-white",
                    viewingChecklistOrder.serviceVerification?.status === 'verified' ? "bg-green-600" :
                    viewingChecklistOrder.serviceVerification?.status === 'rejected' ? "bg-red-600" :
                    "bg-yellow-600"
                  )}>
                    {viewingChecklistOrder.serviceVerification?.status === 'verified' ? 'Approved by Service' :
                     viewingChecklistOrder.serviceVerification?.status === 'rejected' ? 'Rejected by Service' :
                     'Pending Service Check'}
                  </Badge>
                </div>

                {/* Checklist items list */}
                <div className="space-y-3">
                  {checklistConfig.map((cfg, idx) => {
                    const item = checklist[cfg.key] || { checked: false, value: '', verified: false };
                    return (
                      <div
                        key={cfg.key}
                        className={cn(
                          "p-3 rounded-lg border flex items-center justify-between transition-all",
                          item.checked
                            ? (item.verified ? "bg-green-50/40 border-green-200" : "bg-orange-50/40 border-orange-200")
                            : "bg-gray-50/40 border-gray-150 opacity-60"
                        )}
                      >
                        <div>
                          <p className="font-semibold text-sm text-gray-800">{idx + 1}. {cfg.label}</p>
                          {item.checked ? (
                            <p className="text-xs text-gray-600 mt-1">
                              Agreed: <strong className="text-blue-700">{cfg.valueType === 'number' ? `₹${item.value}` : (cfg.valueType === 'none' ? 'Agreed' : item.value || 'N/A')}</strong>
                            </p>
                          ) : (
                            <p className="text-xs text-gray-400 mt-0.5">Not discussed with customer</p>
                          )}
                        </div>

                        <div>
                          {item.checked ? (
                            item.verified ? (
                              <Badge className="bg-green-100 text-green-800 border-green-200 font-bold flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3 text-green-600" />
                                Verified
                              </Badge>
                            ) : (
                              <Badge className="bg-orange-100 text-orange-800 border-orange-200 font-bold flex items-center gap-1">
                                <Clock className="h-3 w-3 text-orange-600 animate-pulse" />
                                Pending Check
                              </Badge>
                            )
                          ) : (
                            <span className="text-xs text-gray-400 font-medium">N/A</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {viewingChecklistOrder.serviceVerification?.remarks && (
                  <div className="p-3 bg-gray-50 rounded-lg border text-xs text-gray-600 space-y-1">
                    <span className="font-bold text-gray-700">Service Team Remarks:</span>
                    <p className="italic">"{viewingChecklistOrder.serviceVerification.remarks}"</p>
                  </div>
                )}
              </div>
            );
          })() : (
            <div className="text-center py-8 text-gray-455">
              No order data found.
            </div>
          )}

          <div className="flex justify-end pt-4 border-t">
            <Button
              className="px-5 bg-blue-600 hover:bg-blue-700 text-white"
              onClick={() => setIsViewChecklistModalOpen(false)}
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {isOrderFormModalOpen && (
        <OrderFormModal
          open={isOrderFormModalOpen}
          onOpenChange={(v) => { setIsOrderFormModalOpen(v); if (!v) { setOrderFormOrder(null); setOrderFormLead(null); } }}
          orderId={orderFormOrder?._id}
          order={orderFormOrder}
          lead={orderFormLead}
          onSaved={() => queryClient.invalidateQueries({ queryKey: ['leads'] })}
        />
      )}

      <DeliveryEstimatorModal open={isEstimatorOpen} onOpenChange={setIsEstimatorOpen} />
      <DeliveryEstimatorModal open={!!estimateLead} onOpenChange={(o) => { if (!o) setEstimateLead(null); }} lead={estimateLead}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['leads'] })} />
    </div>
  );
};

export default Leads;
