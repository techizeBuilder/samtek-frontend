import React, { useState, useEffect, useRef } from 'react';
import { realMobile } from '@/lib/leadMobile'; // F2: a lead with no number
import { provisionalNote } from '@/utils/priceProvisional';
import ProductName from '@/components/products/ProductName'; // feature 68: name, variant under it
import { resolveLeadProducts, productLabel, plantLabel, variantOf } from '@/lib/productLabel'; // feature 68
import { autoHeading, tagPlant } from '@/lib/quotationHeading'; // feature 74: the heading names the product / plant
import { buildPriceList, DEFAULT_FORMAT } from '@/lib/priceListTable'; // feature 73: the Price List from today's Product / Motor Master
import { lineDetailText, motorNotes, needsText, powerNeeds, isMotorNeed, motorFits, isMotor as isMotorItem } from '@/lib/quotationLine'; // feature 73 part 2
import PriceListFormatModal from '@/components/sales/PriceListFormatModal'; // feature 73
import { useLocation } from 'wouter';
import {
  ArrowLeft,
  Search,
  Plus,
  Trash2,
  Download,
  Send,
  FileText,
  Printer,
  ChevronRight,
  Package,
  ShoppingCart,
  Users,
  Building,
  CheckCircle2,
  History,
  X,
  Settings2 // feature 73: the Price List Format button
} from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { toast } from "@/hooks/use-toast";
import { generateQuotationPDF } from '@/utils/generateQuotationPDF';
import { buildQuotationNumber } from '@/utils/quotationNumber';
import { leadApi } from '@/api/leadService';
import html2canvas from 'html2canvas';
import QuotationHistoryModal from '@/components/sales/QuotationHistoryModal';

// Dummy Products Data
// Helper to convert number to words
const numberToWords = (num) => {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const convert = (n) => {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
    if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' and ' + convert(n % 100) : '');
    if (n < 100000) return convert(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 !== 0 ? ' ' + convert(n % 1000) : '');
    if (n < 10000000) return convert(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 !== 0 ? ' ' + convert(n % 100000) : '');
    return 'Large Amount';
  };

  if (num === 0) return 'Zero';
  return convert(Math.floor(num)) + ' Only';
};

const Quotation = () => {
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const queryParams = new URLSearchParams(window.location.search);
  const leadId = queryParams.get('lead_id');

  const [step, setStep] = useState('select_type'); // select_type, product_selection, builder, preview, price_list_selection, price_list_preview
  const [isQuotationHistoryOpen, setIsQuotationHistoryOpen] = useState(false);
  const [quotationType, setQuotationType] = useState('Customer'); // Price List, Dealer, Customer, PI
  const [selectedItems, setSelectedItems] = useState([]);

  // Additional Charges state
  const [additionalCharges, setAdditionalCharges] = useState([]); // [{id, name, price, gst}]
  const [showChargesPicker, setShowChargesPicker] = useState(false);
  const [chargePickerChecked, setChargePickerChecked] = useState({});

  // Item name/description inline editing
  const [editingItemField, setEditingItemField] = useState(null); // {id, field} or null
  // Feature 74: the salesperson's own heading ('' = automatic) and its edit box (null = closed).
  const [customHeading, setCustomHeading] = useState('');
  const [headingDraft, setHeadingDraft] = useState(null);

  const getImageUrl = (path) => {
    if (!path || path.trim() === '') return null; // no image
    if (path.startsWith('data:')) return path;   // base64 image — use as-is
    if (path.startsWith('http')) return path;     // absolute URL — use as-is
    // relative server path — prepend backend base URL
    const baseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace('/api', '');
    return `${baseUrl}${path}`;
  };
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchCategory, setSearchCategory] = useState('All');
  const [searchPlant, setSearchPlant] = useState('All');
  const [searchSubCategory, setSearchSubCategory] = useState('All');
  // Plant and Category are mutually exclusive starting points: whichever one
  // the user touches first "claims" the filter bar until Reset. Picking
  // Plant first still lets Category/SubCategory narrow further (they scope
  // to that plant's own items), but picking Category first locks the Plant
  // dropdown out entirely — you can't mix "browse by plant" with "start
  // from the full product category list" in the same search.
  const [filterLockedBy, setFilterLockedBy] = useState(null); // null | 'plant' | 'category'
  // Applied filters — only set when Search button is clicked
  const [appliedFilters, setAppliedFilters] = useState({
    keyword: '', plantId: 'All', plantItemIds: null, category: 'All', subCategory: 'All', mode: null
    // mode: null | 'filter' (plant+cat+subcat used) | 'keyword'
  });
  const [buyerType, setBuyerType] = useState('Customer'); // Dealer or Customer
  const [selectedPriceListCategory, setSelectedPriceListCategory] = useState(null);

  // ─── Terms & Conditions state ────────────────────────────────
  // Fetch dynamic quotation settings
  const { data: adminSettingsData } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => {
      const token = localStorage.getItem('token');
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const res = await fetch(`${apiBase}/admin-settings/`, { headers: { Authorization: `Bearer ${token}` } });
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  const dynTerms = adminSettingsData?.settings?.termsAndConditions;
  const dynCharges = adminSettingsData?.settings?.additionalCharges;
  const dynNotes = adminSettingsData?.settings?.quotationNotes;

  // Quotation Number — built from Admin Settings > General > Quotation Settings
  // > Number Setting (prefix/suffix/bifurcator/financial year). The most
  // recently saved setting is treated as the active format; falls back to the
  // legacy "SM-" prefix if nothing has been configured yet.
  const quotationNumberSettings = adminSettingsData?.settings?.quotationNumberSettings;
  const activeNumberSetting = (quotationNumberSettings && quotationNumberSettings.length > 0)
    ? quotationNumberSettings[quotationNumberSettings.length - 1]
    : null;
  const getQuotationNo = () => buildQuotationNumber(activeNumberSetting, leadData?.leadCode);

  const ALL_TERMS = (dynTerms && dynTerms.length > 0)
    ? dynTerms.map((t, i) => ({ id: t._id || i + 1, heading: t.heading, text: t.text }))
    : [
    { id: 1, heading: 'Jurisdiction', text: 'All disputes will be settled under Ghaziabad, Uttar Pradesh jurisdiction only.' },
    { id: 2, heading: 'Prices & Packing', text: 'All prices are Ex-Works Ghaziabad, excluding packing, transport, insurance, and taxes (charged at actuals)' },
    { id: 3, heading: 'Validity', text: 'Quotation valid for 30 days from the issue date. Prices may change thereafter.' },
    { id: 4, heading: 'Payment Terms', text: '50% advance with order and balance before dispatch (or 100% advance under bank terms). Delayed payment attracts 30% yearly interest and voids warranty.' },
    { id: 5, heading: 'Order Confirmation & Cancellation', text: 'Advance payment confirms acceptance of all terms. In case of cancellation, the advance is non-refundable.' },
    { id: 6, heading: 'Delivery', text: 'Normal delivery time is 25–30 working days, depending on design and workload.' },
    { id: 7, heading: 'Warranty', text: 'OEM warranty applies to bought-out parts (motors, sensors, drives, etc.). Wear-and-tear or mishandling is not covered.' },
    { id: 8, heading: 'Product & Packaging', text: "Customer must share product and packing details. If delayed, SAMTEK may arrange the same at customer's cost." },
    { id: 9, heading: 'Dispatch & Clearance', text: "Dispatch only after full payment. If goods aren't collected within 10 days, SAMTEK may return them at buyer's cost." },
    { id: 10, heading: 'Inspection', text: "Inspection allowed at factory with 15 days' prior notice. Third-party inspection charges are borne by the customer." },
    { id: 11, heading: 'Installation & Commissioning', text: '1. Engineer will be deputed after receiving written confirmation from the customer. 2. All travel, lodging, boarding, and local conveyance expenses shall be borne by the customer.' },
    { id: 12, heading: 'Transit & Short Shipment', text: 'Customer must insure goods before dispatch. SAMTEK is not liable for transit loss.' },
    { id: 13, heading: 'Not In Our Scope Of Supply', text: 'Civil and foundation work required for machine installation is not included.' },
  ];

  const ALL_SERVICE_CHARGES = (dynCharges && dynCharges.length > 0)
    ? dynCharges.map(c => ({ id: c._id || c.name.toLowerCase().replace(/\s+/g, '_'), name: c.name, price: c.price || 0, gst: c.gst ?? 18 }))
    : [
    { id: 'installation', name: 'Installation Charges', price: 10000, gst: 18 },
    { id: 'freight',      name: 'Freight Charges',      price: 3000,  gst: 18 },
    { id: 'storage10',   name: 'STORAGE TANK 10 TON',  price: 0,     gst: 18 },
    { id: 'storage5',    name: 'STORAGE TANK 05 TON',  price: 160000, gst: 18 },
    { id: 'amc',         name: 'AMC Charges',           price: 5000,  gst: 18 },
    { id: 'training',    name: 'Training Charges',      price: 2000,  gst: 18 },
  ];

  const ALL_ADDITIONAL_NOTES = (dynNotes && dynNotes.length > 0)
    ? dynNotes.map(n => n.text)
    : [
    'The Semi-Skill and Unskilled Manpower, Along With Material Handling Equipment, Required For The Installation Of The Complete Plant.',
    'The Civil & Foundation Work Required For Installation of The Machine.',
    'Installation Charges Are Extra',
    'Tools Will be Provided By The Customer.',
    'Logging & Boarding Facilities Are To Be Provided By The Customer.',
  ];

  // Selected T&C: array of { id, heading, text } (user can add custom ones too)
  const [selectedTerms, setSelectedTerms] = useState([]);
  const [showTermsPicker, setShowTermsPicker] = useState(false);
  const [termPickerChecked, setTermPickerChecked] = useState({});

  // Selected Additional Notes: array of strings
  const [selectedNotes, setSelectedNotes] = useState([]);
  const [showNotesPicker, setShowNotesPicker] = useState(false);
  const [notePickerChecked, setNotePickerChecked] = useState({});

  // Fetch Real Items for Price List (Dynamic Data)
  const { data: priceListResponse, isLoading: priceListLoading } = useQuery({
    queryKey: ['price-list-items'],
    queryFn: async () => {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${import.meta.env.VITE_API_URL || '/api'}/sales/items?limit=1000&type=Product`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      return res.data;
    }
  });

  // Feature 73 (17 Dec 2026): which product fields the Price List shows (the company's Price List Format).
  const { data: priceListFormatResponse, isFetched: formatFetched, isError: formatError } = useQuery({
    queryKey: ['price-list-format'],
    queryFn: async () => {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${import.meta.env.VITE_API_URL || '/api'}/sales/price-list-format`, { headers: { Authorization: `Bearer ${token}` } });
      return res.data?.data;
    },
    staleTime: 60 * 1000,
  });
  const [showPriceListFormat, setShowPriceListFormat] = useState(false);
  // Feature 75 (18 Dec 2026): switches changed for the list on screen only ("Apply to this list"; null = the person's
  // default, else the company's). Not saved; gone when the page is left. docs/client-features-2026-12/75-…-logic.md
  const [listFormat, setListFormat] = useState(null);
  // Feature 73 part 2 (19 Dec 2026): a Customer / Dealer / PI line's detail text from Product Master's own fields, with the
  // person's Price List Format (their default, else the company's), stamped when the line is added, so a saved quotation
  // keeps its text. An empty result isn't stamped (the old rule stays). docs/client-features-2026-12/73-part2-…-plan.md
  const formatSettled = formatFetched || formatError;
  const withDetail = (line) => {
    const text = lineDetailText(line, priceListFormatResponse || DEFAULT_FORMAT);
    return text ? { ...line, specUsageText: text } : line;
  };
  // "Without Motor" / "Motor included (0.5 HP motor, line 2)" per machine line that needs a motor (P3, P6).
  const lineMotorNotes = motorNotes(selectedItems);

  // Group items by SubCategory for the Price List (one entry per SubCategory,
  // containing every Product item that belongs to it)
  const priceOf = (item) => buyerType === 'Dealer' ? (item.dealerPrice || item.mrp || 0) : (item.mrp || 0);

  const subCategoryMap = {};
  (priceListResponse?.items || []).forEach((item) => {
    const subCategory = (item.subCategory || '').trim();
    if (!subCategory) return; // skip items with no subCategory - nothing to group them into
    if (!subCategoryMap[subCategory]) subCategoryMap[subCategory] = [];
    subCategoryMap[subCategory].push(item);
  });

  const PRICE_LIST_DATA = Object.keys(subCategoryMap).map((subCategory) => {
    const products = [...subCategoryMap[subCategory]].sort((a, b) => (a.code || '').localeCompare(b.code || ''));
    const prices = products.map(priceOf);
    return {
      id: subCategory,
      subCategory,
      products,
      count: products.length,
      minPrice: Math.min(...prices),
      maxPrice: Math.max(...prices)
    };
  });

  const pdfRef = useRef();
  const pageRefs = useRef([]); // refs for individual page blocks
  // Guards the lead-auto-select effect below so it only ever runs once.
  const autoSelectedFromLeadRef = useRef(false);
  // Fetch Lead Data
  const { data: leadResponse } = useQuery({
    queryKey: ['lead', leadId],
    queryFn: async () => {
      if (!leadId) return null;
      const token = localStorage.getItem('token');
      const res = await axios.get(`${import.meta.env.VITE_API_URL || '/api'}/leads/${leadId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      return res.data;
    },
    enabled: !!leadId,
    staleTime: 0,          // always fetch fresh — lead data may be updated between visits
    refetchOnMount: true,
  });

  const leadData = leadResponse?.lead;

  // Fetch the user's company to get the stamp URL
  const { data: companyResponse } = useQuery({
    queryKey: ['my-company'],
    queryFn: async () => {
      const token = localStorage.getItem('token');
      const userStr = localStorage.getItem('user');
      const user = userStr ? JSON.parse(userStr) : null;
      const companyId = user?.companyId || user?.company?._id;
      if (!companyId) return null;
      const res = await axios.get(`${import.meta.env.VITE_API_URL || '/api'}/super-admin/companies/${companyId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      return res.data;
    },
    staleTime: 1000 * 60 * 10
  });

  const companyStampUrl = companyResponse?.company?.stampUrl
    ? `${(import.meta.env.VITE_API_URL || 'http://localhost:5000').replace('/api', '')}${companyResponse.company.stampUrl}`
    : null;

  // Company logo — dynamic per company (whatever the Company Admin uploaded
  // on My Company), falling back to the default Samtek logo when the company
  // hasn't uploaded one. Same convention as Sidebar.jsx's companyLogoUrl.
  const companyLogoUrl = companyResponse?.company?.logoUrl
    ? `${(import.meta.env.VITE_API_URL || 'http://localhost:5000').replace('/api', '')}${companyResponse.company.logoUrl}`
    : '/logo Semtek.webp';

  // ─── Logged-in salesman data (for Thanks & Regards) ─────────
  const loggedInUser = (() => {
    try {
      const userStr = localStorage.getItem('user');
      return userStr ? JSON.parse(userStr) : null;
    } catch { return null; }
  })();

  // Company data from API (for dynamic header details)
  const companyData = companyResponse?.company || {};
  const companyGst = companyData.gst || '';
  const companyMobile = companyData.mobile || '';
  const companyEmail = companyData.email || '';
  const companyWebsite = companyData.website || '';
  const companyName = companyData.name || companyData.unitName || 'Samtek Machinery';
  const companySocialLinks = companyData.socialLinks || [];

  // Bank details from the salesman's company (set by Company Admin in My Company).
  // Not set → fields stay empty on preview/print/download/email.
  const companyBankDetails = {
    companyName:   companyData.bankDetails?.companyName || '',
    bankName:      companyData.bankDetails?.bankName || '',
    accountNumber: companyData.bankDetails?.accountNumber || '',
    ifsc:          companyData.bankDetails?.ifsc || '',
    branch:        companyData.bankDetails?.branch || ''
  };

  // ─── Helper: get icon SVG for social link type ──────────────────────────────
  const getSocialIcon = (type) => {
    const icons = {
      website: <svg viewBox="0 0 24 24" className="w-4 h-4 text-blue-500 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>,
      email: <svg viewBox="0 0 24 24" className="w-4 h-4 fill-gray-700 shrink-0"><path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/></svg>,
      facebook: <svg viewBox="0 0 24 24" className="w-4 h-4 fill-blue-600 shrink-0"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>,
      instagram: <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" style={{fill:'url(#igGrad)'}}><defs><linearGradient id="igGrad" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stopColor="#f09433"/><stop offset="25%" stopColor="#e6683c"/><stop offset="50%" stopColor="#dc2743"/><stop offset="75%" stopColor="#cc2366"/><stop offset="100%" stopColor="#bc1888"/></linearGradient></defs><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>,
      linkedin: <svg viewBox="0 0 24 24" className="w-4 h-4 fill-blue-700 shrink-0"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>,
      twitter: <svg viewBox="0 0 24 24" className="w-4 h-4 fill-sky-500 shrink-0"><path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z"/></svg>,
      youtube: <svg viewBox="0 0 24 24" className="w-4 h-4 fill-red-600 shrink-0"><path d="M23.495 6.205a3.007 3.007 0 0 0-2.088-2.088c-1.87-.501-9.396-.501-9.396-.501s-7.507-.01-9.396.501A3.007 3.007 0 0 0 .527 6.205a31.247 31.247 0 0 0-.522 5.805 31.247 31.247 0 0 0 .522 5.783 3.007 3.007 0 0 0 2.088 2.088c1.868.502 9.396.502 9.396.502s7.506 0 9.396-.502a3.007 3.007 0 0 0 2.088-2.088 31.247 31.247 0 0 0 .5-5.783 31.247 31.247 0 0 0-.5-5.805zM9.609 15.601V8.408l6.264 3.602z"/></svg>,
      other: <svg viewBox="0 0 24 24" className="w-4 h-4 text-gray-600 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>,
    };
    return icons[type] || icons.other;
  };

  // ─── localStorage key for this lead's quotation state ────────
  const quotationStateKey = leadId ? `quotation_state_${leadId}` : null;

  // Restore the saved quotation (Update Quotation flow) and skip "Select Type".
  // Feature 76 (18 Dec 2026): the server's copy first (any computer, anyone on the lead), else this browser's copy (a
  // quotation saved before the build). Waits for a fresh fetch (gcTime 0: never a cached older copy). Runs once.
  // docs/client-features-2026-12/76-quotation-saved-on-server-logic.md
  const draftQuery = useQuery({
    queryKey: ['quotation-draft', leadId],
    queryFn: async () => (await leadApi.getQuotationDraft(leadId))?.data || null,
    enabled: !!leadId,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const draftSettled = !leadId || draftQuery.isFetchedAfterMount || draftQuery.isError;
  const draftRestoreDoneRef = useRef(false);
  const draftRestoredRef = useRef(false); // a saved quotation was put back → the lead's picks don't fill it again
  useEffect(() => {
    if (draftRestoreDoneRef.current || !quotationStateKey || !draftSettled) return;
    draftRestoreDoneRef.current = true;
    let state = draftQuery.data?.state;
    if (!state?.selectedItems?.length) {
      try { state = JSON.parse(localStorage.getItem(quotationStateKey) || 'null'); } catch (e) { state = null; }
    }
    if (!state?.selectedItems?.length) return; // nothing useful saved
    draftRestoredRef.current = true;
    setSelectedItems(state.selectedItems);
    if (state.quotationType) setQuotationType(state.quotationType);
    if (state.selectedTerms?.length) setSelectedTerms(state.selectedTerms);
    if (state.selectedNotes?.length) setSelectedNotes(state.selectedNotes);
    if (state.additionalCharges?.length) setAdditionalCharges(state.additionalCharges.map(c => ({ ...c, gst: c.gst ?? 18 })));
    if (typeof state.customHeading === 'string') setCustomHeading(state.customHeading); // feature 74
    // Jump straight to product selection — skip "Select Type" screen
    setStep('product_selection');
  }, [draftSettled]); // eslint-disable-line react-hooks/exhaustive-deps

  // Feature 76: save the quotation on the server (with this browser's copy) — never blocks a download / send.
  const saveQuotationState = () => {
    const state = { selectedItems, quotationType, selectedTerms, selectedNotes, additionalCharges, customHeading };
    if (quotationStateKey) {
      try { localStorage.setItem(quotationStateKey, JSON.stringify(state)); } catch (e) { /* full / private mode */ }
    }
    if (leadId && selectedItems.length) {
      leadApi.saveQuotationDraft(leadId, state).catch(err => console.error('Failed to save the quotation on the server:', err));
    }
  };

  // Fetch Plants (Plant Master) — used purely as a filter to narrow the item
  // list down to just the machines/motors mapped into a selected plant. A
  // plant has no Item of its own to sell, so it's never a selectable row.
  const { data: plantsResponse, isLoading: plantsLoading } = useQuery({
    queryKey: ['rd-plants'],
    queryFn: async () => {
      const token = localStorage.getItem('token');
      // Sales-scoped read, not R&D's own /rd/plants — Sales roles were
      // never granted rnd.plantMaster.view, so this 403'd for every real
      // Sales user and the filter silently showed no plants (confirmed
      // 2026-09-03).
      const res = await axios.get(`${import.meta.env.VITE_API_URL || '/api'}/sales/plants?discontinued=false`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      return res.data;
    }
  });

  // Fetch Categories from Category collection (company-filtered)
  const { data: categoriesResponse } = useQuery({
    queryKey: ['inventory-categories'],
    queryFn: async () => {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${import.meta.env.VITE_API_URL || '/api'}/categories`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      return res.data;
    }
  });

  // Fetch Real Items from Sales-specific endpoint — Product Master machines
  // + Motor Master motors. Plant Master bundles are never items in this list
  // (a plant has no salable Item of its own); they're used below purely as
  // a filter to narrow this same list down to a plant's mapped components.
  const { data: itemsResponse, isLoading: itemsLoading, refetch: refetchItems } = useQuery({
    queryKey: ['sales-items'],
    queryFn: async () => {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${import.meta.env.VITE_API_URL || '/api'}/sales/items?limit=1000`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      return res.data;
    }
  });

  const productsList = itemsResponse?.items || [];
  const categories = [...new Set(productsList.map(p => p.category))];

  // ─── Quotation heading (feature 74): the salesperson's own, else the plant(s), else the Product Names ───
  // lib/quotationHeading.js; docs/client-features-2026-12/74-quotation-heading-logic.md
  const quotationHeading = (customHeading.trim() || autoHeading(selectedItems, leadData?.productRequired)).toUpperCase();

  // Plants available to filter by (Plant Master bundles for this company)
  const allPlants = plantsResponse?.data || [];

  // Item ids belonging to the selected plant's mapped machines/motors — null
  // means "no plant selected", i.e. don't narrow by plant at all.
  const selectedPlantItemIds = (() => {
    if (searchPlant === 'All') return null;
    const plant = allPlants.find(pl => pl._id === searchPlant);
    if (!plant) return new Set();
    const ids = [
      ...(plant.machines || []).map(m => m.item?._id).filter(Boolean),
      ...(plant.motors || []).map(m => m.item?._id).filter(Boolean),
    ];
    return new Set(ids);
  })();

  // itemId -> quantity the applied plant needs of it (e.g. 2 of a motor).
  // Keyed off appliedFilters.plantId (the plant actually narrowing the list
  // right now), not the live searchPlant dropdown, so it always matches what
  // the picker is showing. Used to seed a selected item's quantity so the
  // quotation total reflects the plant's real bill of materials instead of
  // silently defaulting every item to 1.
  // Feature 74: the plant the picker is filtered by (null = none) — a line added from it remembers it (the heading).
  const appliedPlantDoc = appliedFilters.plantId === 'All' ? null : (allPlants.find(pl => pl._id === appliedFilters.plantId) || null);
  const appliedPlantItemQuantities = (() => {
    if (appliedFilters.plantId === 'All') return null;
    const plant = appliedPlantDoc;
    if (!plant) return new Map();
    const map = new Map();
    (plant.machines || []).forEach(m => { if (m.item?._id) map.set(m.item._id, m.quantity || 1); });
    (plant.motors || []).forEach(m => { if (m.item?._id) map.set(m.item._id, m.quantity || 1); });
    return map;
  })();

  // Categories present among the (optionally plant-narrowed) item list
  const allCategoriesList = categoriesResponse?.categories || [];
  const categoriesByPlant = (() => {
    const base = selectedPlantItemIds === null
      ? productsList
      : productsList.filter(p => selectedPlantItemIds.has(p._id));
    return [...new Set(base.map(p => p.category).filter(Boolean))].sort();
  })();

  // SubCategories from Category collection's subcategories array, filtered by selected category
  const subCategoriesByCategoryAndPlant = (() => {
    if (searchCategory === 'All') return [];
    // Case-insensitive match because item.category and Category collection name may differ in case
    const catDoc = allCategoriesList.find(
      c => c.name.toLowerCase().trim() === searchCategory.toLowerCase().trim()
    );
    if (catDoc) return (catDoc.subcategories || []).filter(Boolean).sort();
    // Fallback: derive from the (optionally plant-narrowed) item list if no Category doc matched
    const base = selectedPlantItemIds === null
      ? productsList
      : productsList.filter(p => selectedPlantItemIds.has(p._id));
    return [...new Set(
      base
        .filter(p => p.category?.toLowerCase().trim() === searchCategory.toLowerCase().trim())
        .map(p => p.subCategory)
        .filter(Boolean)
    )].sort();
  })();
  const handleAddItem = (product) => {
    // Toggle: if already selected, unselect it
    const existing = selectedItems.find(item => item.id === product._id);
    if (existing) {
      setSelectedItems(selectedItems.filter(item => item.id !== product._id));
      return;
    }
    setSelectedItems([...selectedItems, withDetail(tagPlant({
      ...product,
      id: product._id,
      price: buyerType === 'Dealer' ? (product.dealerPrice || product.mrp || 0) : (product.mrp || 0),
      quantity: appliedPlantItemQuantities?.get(product._id) || 1,
      gst: 18
    }, appliedPlantItemQuantities?.has(product._id) ? appliedPlantDoc : null))]); // feature 74: a line added under the Plant filter remembers the plant
  };

  const handleRemoveItem = (id) => {
    setSelectedItems(selectedItems.filter(item => item.id !== id));
  };

  // Auto-select this lead's own picks (machines and/or plants, however many
  // — Leads' ProductPlantPicker allows any mix) the first time this
  // quotation's catalog data is ready, same shape handleAddItem produces so
  // these rows behave identically to a manual pick. A plant pick expands
  // into ALL of its machines AND motors (motors only ever enter a quotation
  // through a plant, never standalone — confirmed 2026-09-03), each at the
  // plant's own recorded quantity; a machine pick is added directly at
  // quantity 1. Guarded by autoSelectedFromLeadRef so it only ever runs
  // once — a restored draft (the mount-time effect above) already leaves
  // selectedItems non-empty by the time this fires, so it naturally skips.
  useEffect(() => {
    if (autoSelectedFromLeadRef.current) return;
    // Feature 76: wait for the saved quotation (server) — when one was put back, the lead's picks don't refill it.
    if (!draftSettled) return;
    if (draftRestoredRef.current) { autoSelectedFromLeadRef.current = true; return; }
    if (!leadId || !leadData?.productRequired) return;
    if (selectedItems.length > 0) return;
    // Wait for BOTH queries to actually settle — checking array length alone
    // (previous version) fired the moment either one had ANY data, even
    // while the other was still empty/mid-fetch, so a lead mixing a plant
    // with a standalone machine only ever got the plant's items: allPlants
    // would resolve first, the guard let the effect through with
    // productsList still [], and the ref flag then blocked it from ever
    // retrying once productsList actually loaded (real bug, caught
    // 2026-09-03).
    if (itemsLoading || plantsLoading) return;
    if (!formatSettled) return; // feature 73 part 2: the person's Price List Format first (the lines' text)

    // Feature 68: the lead's picks by id; an old lead's text only when exactly one product / plant fits (never guessed).
    const wanted = resolveLeadProducts(leadData, productsList, allPlants);

    const picked = [];
    const pickedIds = new Set();
    // Feature 74: `plant` = the plant this line came from (the heading names it); a line already added from
    // another plant (or as a machine) still gets this plant's tag.
    const addPicked = (product, quantity, plant = null) => {
      if (!product) return;
      if (pickedIds.has(product._id)) {
        const i = picked.findIndex(x => x.id === product._id);
        if (i >= 0 && plant) picked[i] = tagPlant(picked[i], plant);
        return;
      }
      pickedIds.add(product._id);
      picked.push(withDetail(tagPlant({
        ...product,
        id: product._id,
        price: buyerType === 'Dealer' ? (product.dealerPrice || product.mrp || 0) : (product.mrp || 0),
        quantity: quantity || 1,
        gst: 18,
      }, plant)));
    };

    const blockedPlants = [];
    wanted.plants.forEach(plant => {
      // Picked on the lead before one of its machines/motors was
      // discontinued or un-released — same rule as the Plant dropdown:
      // not selectable now, so its items aren't auto-added either.
      if (plant.unavailableItems?.length > 0) { blockedPlants.push(plant); return; }
      (plant.machines || []).forEach(m => { if (m.item) addPicked(m.item, m.quantity, plant); });
      (plant.motors || []).forEach(m => { if (m.item) addPicked(m.item, m.quantity, plant); });
    });
    wanted.products.forEach(item => addPicked(item, 1));
    if (wanted.ambiguous.length > 0) {
      toast({
        title: 'Pick the variant',
        description: wanted.ambiguous.map(a => `${a.text}: ${a.count} ${a.kind === 'Plant' ? 'plants' : 'variants'} have this name. Add the one you mean.`).join(' · '),
      });
    }

    if (picked.length > 0) {
      setSelectedItems(picked);
    }
    if (blockedPlants.length > 0) {
      toast({
        title: 'Plant not available',
        description: blockedPlants.map(pl => `${pl.name}: ${pl.unavailableItems.map(u => `${u.name} (${u.code}) is ${u.reason === 'Discontinued' ? 'discontinued' : 'not released'}`).join('; ')}`).join(' · '),
        variant: 'destructive',
      });
    }
    // Mark done regardless of whether any name actually matched, so a lead
    // whose picks don't resolve to real catalog rows (renamed/discontinued
    // since) doesn't keep retrying every time productsList/allPlants refetch.
    autoSelectedFromLeadRef.current = true;
  }, [leadId, leadData, productsList, allPlants, selectedItems, buyerType, itemsLoading, plantsLoading, draftSettled, formatSettled]);

  // Feature 73 part 2 (P6): the picker opens on the motors that fit this machine's motor need.
  const openMatchingMotors = (item, need) => {
    setSearchKeyword('');
    setSearchPlant('All');
    setSearchCategory('All');
    setSearchSubCategory('All');
    setFilterLockedBy(null);
    setAppliedFilters({ keyword: '', plantId: 'All', plantItemIds: null, category: 'All', subCategory: 'All', mode: 'motorMatch', need, forName: productLabel(item) });
    setStep('product_selection');
  };

  const handleUpdateItem = (id, field, value) => {
    setSelectedItems(selectedItems.map(item =>
      item.id === id ? { ...item, [field]: value } : item
    ));
  };

  // Unit Price cannot be dropped below the item's MSP (Sale Price from
  // Inventory) — checked on blur so the user can still type freely (an
  // onChange clamp would fight every keystroke while typing a new value).
  const handlePriceBlur = (item) => {
    const msp = Number(item.salePrice) || 0;
    if (msp > 0 && Number(item.price) < msp) {
      handleUpdateItem(item.id, 'price', msp);
      toast({
        title: 'Price adjusted to MSP',
        description: `${productLabel(item)}: price cannot go below the Minimum Selling Price of ₹${msp.toLocaleString()}.`,
        variant: 'destructive'
      });
    }
  };

  const captureHTMLToPDF = async (returnBase64 = false) => {
    const element = pdfRef.current;
    if (!element) throw new Error('Preview element not found');

    const canvas = await html2canvas(element, {
      scale: 1.5,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      imageTimeout: 15000,
    });

    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pdfW = pdf.internal.pageSize.getWidth();
    const scaleY = canvas.height / element.offsetHeight;

    // Find all product rows
    const allRows = Array.from(element.querySelectorAll('tr.pdf-product-row'));
    const containerTop = element.getBoundingClientRect().top;

    const bottomOfEl = (el) => {
      return (el.getBoundingClientRect().bottom - containerTop) * scaleY;
    };

    // Build page cuts:
    // - Page 1 ends after product[0]
    // - Pages 2..N-1 end after every 2 additional products
    // - If last group has 1 product → it goes with billing (no cut)
    const cuts = [];
    if (allRows.length > 0) {
      cuts.push(bottomOfEl(allRows[0])); // after product 1
      let i = 1;
      while (i < allRows.length) {
        const remaining = allRows.length - i;
        if (remaining >= 2) {
          cuts.push(bottomOfEl(allRows[i + 1]));
          i += 2;
        } else {
          break; // 1 remaining → flows with billing
        }
      }
    }
    cuts.push(canvas.height); // final page

    // Render slices
    let prevY = 0;
    for (let idx = 0; idx < cuts.length; idx++) {
      const cutY = cuts[idx];
      const sliceH = cutY - prevY;
      const sliceHmm = (sliceH * pdfW) / canvas.width;

      const sc = document.createElement('canvas');
      sc.width = canvas.width;
      sc.height = sliceH;
      const ctx = sc.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sc.width, sc.height);
      ctx.drawImage(canvas, 0, -prevY);

      if (idx > 0) pdf.addPage();
      pdf.addImage(sc.toDataURL('image/jpeg', 0.78), 'JPEG', 0, 0, pdfW, sliceHmm);
      prevY = cutY;
    }

    if (returnBase64) return pdf.output('datauristring');
    pdf.save(`Quotation_${leadData?.leadCode || 'New'}.pdf`);
    return null;
  };

  // Snapshot the current line items/charges onto the Lead so the Sales Order
  // Form (post Deal Verification) can auto-fill its item table from the same
  // quotation the customer was actually sent — there is no other backend
  // persistence of quotation line items. Best-effort: never blocks the
  // download/print/email flow if it fails.
  const persistQuotationSnapshot = () => {
    if (!leadId) return;
    leadApi.update(leadId, {
      // Normalize quantity so the Order Form's per-product QTY box always gets
      // a real number (an in-progress cleared input can leave ''/NaN here)
      quotationItems: selectedItems.map(it => ({ ...it, quantity: Number(it.quantity) || 1 })),
      quotationCharges: additionalCharges
    }).catch(err => console.error('Failed to save quotation snapshot on lead:', err));
  };

  const generatePDF = async () => {
    if (step === 'price_list_preview') {
      toast({ title: "Generating PDF...", description: "Capturing price list layout..." });
      try {
        await captureHTMLToPDF(false);
        toast({ title: "Downloaded!", description: "Price list PDF saved successfully." });
      } catch (err) {
        console.error('PDF Error:', err);
        toast({ title: "Error", description: "Failed to generate PDF.", variant: "destructive" });
      }
      return;
    }

    toast({ title: "Generating PDF...", description: "Creating quotation layout..." });
    try {
      await generateQuotationPDF({
        logoDataUrl: companyLogoUrl,
        stampDataUrl: companyStampUrl,
        companyData,
        leadData,
        quotationMeta: {
          no: getQuotationNo(),
          date: new Date().toLocaleDateString('en-GB'),
          validTill: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB'),
          heading: quotationHeading || leadData?.productRequired || 'QUOTATION'
        },
        selectedItems,
        additionalCharges,
        selectedTerms,
        selectedNotes,
        bankDetails: companyBankDetails,
        loggedInUser,
        fileName: `Quotation_${leadData?.leadCode || 'New'}.pdf`,
        returnBase64: false
      });

      saveQuotationState(); // this browser + the server (feature 76)
      persistQuotationSnapshot();
      toast({ title: "Downloaded!", description: "Quotation PDF saved successfully." });
    } catch (err) {
      console.error('PDF Error:', err);
      toast({ title: "Error", description: "Failed to generate PDF.", variant: "destructive" });
    }
  };

  const handlePrint = async () => {
    if (step === 'price_list_preview') {
      toast({ title: "Preparing print...", description: "Capturing price list layout..." });
      try {
        const dataUri = await captureHTMLToPDF(true);
        const base64 = dataUri.split(',')[1];
        const byteArr = new Uint8Array(atob(base64).split('').map(c => c.charCodeAt(0)));
        const blob = new Blob([byteArr], { type: 'application/pdf' });
        const blobUrl = URL.createObjectURL(blob);
        const frame = document.createElement('iframe');
        frame.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;';
        frame.src = blobUrl;
        document.body.appendChild(frame);
        frame.onload = () => {
          setTimeout(() => {
            frame.contentWindow.focus();
            frame.contentWindow.print();
            setTimeout(() => { document.body.removeChild(frame); URL.revokeObjectURL(blobUrl); }, 3000);
          }, 500);
        };
      } catch (err) {
        console.error('Print Error:', err);
        toast({ title: "Error", description: "Failed to prepare print.", variant: "destructive" });
      }
      return;
    }

    toast({ title: "Preparing print...", description: "Creating quotation layout..." });
    try {
      const dataUri = await generateQuotationPDF({
        logoDataUrl: companyLogoUrl,
        stampDataUrl: companyStampUrl,
        companyData,
        leadData,
        quotationMeta: {
          no: getQuotationNo(),
          date: new Date().toLocaleDateString('en-GB'),
          validTill: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB'),
          heading: quotationHeading || leadData?.productRequired || 'QUOTATION'
        },
        selectedItems,
        additionalCharges,
        selectedTerms,
        selectedNotes,
        bankDetails: companyBankDetails,
        loggedInUser,
        fileName: `Quotation_${leadData?.leadCode || 'New'}.pdf`,
        returnBase64: true
      });

      persistQuotationSnapshot();

      const base64 = dataUri.split(',')[1];
      const byteArr = new Uint8Array(atob(base64).split('').map(c => c.charCodeAt(0)));
      const blob = new Blob([byteArr], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;';
      frame.src = blobUrl;
      document.body.appendChild(frame);
      frame.onload = () => {
        setTimeout(() => {
          frame.contentWindow.focus();
          frame.contentWindow.print();
          setTimeout(() => { document.body.removeChild(frame); URL.revokeObjectURL(blobUrl); }, 3000);
        }, 500);
      };
    } catch (err) {
      console.error('Print Error:', err);
      toast({ title: "Error", description: "Failed to prepare print.", variant: "destructive" });
    }
  };

  const [isSendingEmail, setIsSendingEmail] = useState(false);

  const handleSendEmail = async () => {
    if (!leadData?.email) {
      toast({
        title: "Missing Email",
        description: "This lead does not have an email address assigned.",
        variant: "destructive"
      });
      return;
    }

    try {
      setIsSendingEmail(true);
      toast({ title: "Processing...", description: "Generating quotation layout for email..." });

      let pdfBase64;
      if (step === 'price_list_preview') {
        pdfBase64 = await captureHTMLToPDF(true);
      } else {
        pdfBase64 = await generateQuotationPDF({
          logoDataUrl: companyLogoUrl,
          stampDataUrl: companyStampUrl,
          companyData,
          leadData,
          quotationMeta: {
            no: getQuotationNo(),
            date: new Date().toLocaleDateString('en-GB'),
            validTill: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB'),
            heading: quotationHeading || leadData?.productRequired || 'QUOTATION'
          },
          selectedItems,
          additionalCharges,
          selectedTerms,
          selectedNotes,
          bankDetails: companyBankDetails,
          loggedInUser,
          fileName: `Quotation_${leadData?.leadCode || 'New'}.pdf`,
          returnBase64: true
        });
      }

      const token = localStorage.getItem('token');

      // Prepare recipient list (Main email + Alternate email)
      let recipients = leadData.email;
      if (leadData.alternateEmail) {
        recipients += `, ${leadData.alternateEmail}`;
      }

      toast({ title: "Sending Email...", description: `Sending quotation to ${recipients}` });
      const res = await axios.post(`${import.meta.env.VITE_API_URL || '/api'}/sales/send-quotation-email`, {
        to: recipients,
        customerName: leadData.contactPerson || leadData.companyName,
        leadCode: leadData.leadCode,
        attachmentBase64: pdfBase64,
        provisionalItems: selectedItems.filter(i => provisionalNote(i)).map(i => `${i.code || i.name} (${provisionalNote(i)})`),
        // Compute net amount (items + GST + additional charges incl. their GST) — same formula as renderPreview
        quotationFinalAmount: (() => {
          const itemsSubTotal = selectedItems.reduce((acc, item) => acc + (item.price * item.quantity), 0);
          const itemsGst = selectedItems.reduce((acc, item) => acc + (item.price * item.quantity * (item.gst / 100)), 0);
          const chargesSubTotal = additionalCharges.reduce((acc, c) => acc + c.price, 0);
          const chargesGst = additionalCharges.reduce((acc, c) => acc + c.price * ((c.gst ?? 18) / 100), 0);
          return itemsSubTotal + itemsGst + chargesSubTotal + chargesGst;
        })()
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 60000 // 60 seconds timeout
      });

      if (res.data.success) {
        // Save quotation state for future "Update Quotation" restores (this browser + the server, feature 76)
        saveQuotationState();
        persistQuotationSnapshot();
        toast({
          title: "Success!",
          description: `Quotation has been successfully sent to ${recipients}`,
          className: "bg-green-600 text-white"
        });
        // Invalidate lead queries to update the UI (button text etc)
        queryClient.invalidateQueries({ queryKey: ['lead', leadId] });
        queryClient.invalidateQueries({ queryKey: ['leads'] });
      }
    } catch (error) {
      console.error('Email sending error:', error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to send email. Please check your connection.",
        variant: "destructive"
      });
    } finally {
      setIsSendingEmail(false);
    }
  };

  const renderSelectType = () => (
    <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-8">
      <h1 className="text-3xl font-bold text-gray-800">Select Quotation Type</h1>
      <div className="flex flex-wrap justify-center gap-6">
        {[
          { name: 'Price List', color: 'bg-blue-50 text-blue-600 border-blue-200' },
          { name: 'Dealer Quotation', color: 'bg-gray-50 text-gray-600 border-gray-200' },
          { name: 'Customer Quotation', color: 'bg-green-50 text-green-600 border-green-200' },
          { name: 'PI', color: 'bg-yellow-50 text-yellow-600 border-yellow-200' }
        ].map((type) => (
          <button
            key={type.name}
            onClick={() => {
              setQuotationType(type.name);
              if (type.name === 'Price List') {
                setStep('price_list_selection');
              } else {
                setStep('product_selection');
              }
            }}
            className={`w-48 h-24 rounded-xl border-2 transition-all hover:scale-105 hover:shadow-lg font-bold text-lg flex items-center justify-center ${type.color}`}
          >
            {type.name}
          </button>
        ))}
      </div>
    </div>
  );

  const renderPriceListSelection = () => {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="ghost" onClick={() => setStep('select_type')} className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
          <div className="flex items-center gap-4">
            <Badge variant="outline" className="text-lg py-1 px-4">{quotationType}</Badge>
            {selectedPriceListCategory && (
              <Button onClick={() => setStep('price_list_preview')} className="bg-blue-600">
                Submit Quotation <ChevronRight className="h-4 w-4 ml-2" />
              </Button>
            )}
          </div>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Select Product Category for Price List</CardTitle>
              <p className="text-sm text-blue-600 font-bold mt-1">
                Select one category to generate its full price list quotation
              </p>
            </div>
            <div className="flex items-center gap-8 bg-gray-50 px-4 py-2 rounded-lg border">
              <div className="flex items-center space-x-2">
                <input
                  type="radio"
                  id="dealer"
                  name="buyer_type"
                  checked={buyerType === 'Dealer'}
                  onChange={() => setBuyerType('Dealer')}
                />
                <Label htmlFor="dealer" className="cursor-pointer">Dealer</Label>
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="radio"
                  id="customer"
                  name="buyer_type"
                  checked={buyerType === 'Customer'}
                  onChange={() => setBuyerType('Customer')}
                />
                <Label htmlFor="customer" className="cursor-pointer">Customer</Label>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-4 py-3 text-left w-16">Select</th>
                    <th className="px-4 py-3 text-left w-16">Sno</th>
                    <th className="px-4 py-3 text-left">Product Category</th>
                    <th className="px-4 py-3 text-left">No. of Products</th>
                    <th className="px-4 py-3 text-left">Price Range</th>
                  </tr>
                </thead>
                <tbody>
                  {priceListLoading ? (
                    <tr><td colSpan={5} className="text-center py-10 text-gray-500">Loading price list...</td></tr>
                  ) : PRICE_LIST_DATA.length === 0 ? (
                    <tr><td colSpan={5} className="text-center py-10 text-gray-500">No products found for price list</td></tr>
                  ) : PRICE_LIST_DATA.map((item, idx) => (
                    <tr
                      key={item.id}
                      className={`border-b last:border-0 hover:bg-gray-50 transition-colors cursor-pointer ${selectedPriceListCategory?.id === item.id ? 'bg-blue-50' : ''}`}
                      onClick={() => setSelectedPriceListCategory(item)}
                    >
                      <td className="px-4 py-3 text-center">
                        <input
                          type="radio"
                          checked={selectedPriceListCategory?.id === item.id}
                          readOnly
                          className="h-4 w-4 accent-blue-600"
                        />
                      </td>
                      <td className="px-4 py-3">{idx + 1}</td>
                      <td className="px-4 py-3 font-medium">{item.subCategory}</td>
                      <td className="px-4 py-3 text-gray-500">{item.count}</td>
                      <td className="px-4 py-3">
                        {item.minPrice === item.maxPrice
                          ? `₹${item.minPrice.toLocaleString()}`
                          : `₹${item.minPrice.toLocaleString()} - ₹${item.maxPrice.toLocaleString()}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  const renderProductSelection = () => {
    const af = appliedFilters;
    const filteredProducts = productsList.filter(p => {
      // If nothing applied yet, show all
      if (af.mode === null) return true;

      if (af.mode === 'motorMatch') return motorFits(af.need, p); // feature 73 part 2: Matching motors

      if (af.mode === 'keyword') {
        const kw = af.keyword.toLowerCase();
        return p.name?.toLowerCase().includes(kw) || p.code?.toLowerCase().includes(kw) || variantOf(p).toLowerCase().includes(kw); // feature 68: + the variant
      }

      if (af.mode === 'filter') {
        const matchesPlant = af.plantId === 'All' || (af.plantItemIds && af.plantItemIds.has(p._id));
        const matchesCategory = af.category === 'All' || p.category === af.category;
        const matchesSubCategory = af.subCategory === 'All' || p.subCategory === af.subCategory;
        return matchesPlant && matchesCategory && matchesSubCategory;
      }

      return true;
    });

    const allFilteredSelected = filteredProducts.length > 0 &&
      filteredProducts.every(p => selectedItems.find(i => i.id === p._id));

    const handleSelectAll = () => {
      if (allFilteredSelected) {
        // Deselect all filtered products
        const filteredIds = new Set(filteredProducts.map(p => p._id));
        setSelectedItems(selectedItems.filter(i => !filteredIds.has(i.id)));
      } else {
        // Select all filtered products that aren't already selected
        const newItems = filteredProducts
          .filter(p => !selectedItems.find(i => i.id === p._id))
          .map(p => withDetail(tagPlant({
            ...p,
            id: p._id,
            quantity: appliedPlantItemQuantities?.get(p._id) || 1,
            price: quotationType === 'Dealer' ? (p.dealerPrice || p.mrp || 0) : (p.mrp || 0),
            gst: p.gst || 18,
            description: p.description || ''
          }, appliedPlantItemQuantities?.has(p._id) ? appliedPlantDoc : null))); // feature 74
        setSelectedItems([...selectedItems, ...newItems]);
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="ghost" onClick={() => setStep('select_type')} className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
          <Badge variant="outline" className="text-lg py-1 px-4">{quotationType}</Badge>
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Select Type And View Data</CardTitle>
              <p className="text-sm text-blue-600 font-bold mt-1">
                Requirement For: {leadData?.productRequired || 'Items'} (Lead #{leadData?.leadCode || 'N/A'})
              </p>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {/* Search */}
              <div className="space-y-2">
                <Label>Search Product</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Enter keyword or code..."
                    className="pl-10"
                    value={searchKeyword}
                    onChange={(e) => {
                      setSearchKeyword(e.target.value);
                      // Clear plant/cat/subcat when typing keyword
                      if (e.target.value) {
                        setSearchPlant('All');
                        setSearchCategory('All');
                        setSearchSubCategory('All');
                        setFilterLockedBy(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchKeyword.trim()) {
                        setAppliedFilters({ keyword: searchKeyword.trim(), plantId: 'All', plantItemIds: null, category: 'All', subCategory: 'All', mode: 'keyword' });
                      }
                    }}
                  />
                </div>
              </div>

              {/* Plant filter — narrows the list to just this plant's mapped machines/motors.
                  Locked out once Category has been picked first (see filterLockedBy). */}
              <div className="space-y-2">
                <Label>Plant{filterLockedBy === 'category' && <span className="text-gray-400 font-normal"> (reset filters to use)</span>}</Label>
                <Select
                  value={searchPlant}
                  disabled={filterLockedBy === 'category'}
                  onValueChange={(val) => {
                    setSearchPlant(val);
                    setSearchCategory('All');
                    setSearchSubCategory('All');
                    setSearchKeyword('');
                    if (val === 'All') {
                      if (filterLockedBy === 'plant') setFilterLockedBy(null);
                    } else if (filterLockedBy === null) {
                      setFilterLockedBy('plant');
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All Plants" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Plants</SelectItem>
                    {/* A plant with a discontinued / not-yet-released machine
                        or motor inside is listed but can't be chosen
                        (server's getSalesPlants → unavailableItems). */}
                    {allPlants.map(pl => (
                      <SelectItem key={pl._id} value={pl._id} disabled={pl.unavailableItems?.length > 0}>
                        {plantLabel(pl)}
                        {pl.unavailableItems?.length > 0 && (
                          <span className="block text-[10px] text-amber-700">
                            Not available — {pl.unavailableItems.map(u => `${u.name} (${u.code}) is ${u.reason === 'Discontinued' ? 'discontinued' : 'not released'}`).join('; ')}
                          </span>
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Category filter - when a Plant is selected, narrowed to that
                  plant's own items (Plant Master); otherwise the full Product
                  Master category list (includes 'Motor' for Motor Master items).
                  Picking a category here first (with no Plant selected) locks
                  the Plant filter out until Reset. */}
              <div className="space-y-2">
                <Label>Category</Label>
                <Select
                  value={searchCategory}
                  onValueChange={(val) => {
                    setSearchCategory(val);
                    setSearchSubCategory('All');
                    setSearchKeyword('');
                    if (val === 'All') {
                      if (filterLockedBy === 'category') setFilterLockedBy(null);
                    } else if (filterLockedBy === null) {
                      setFilterLockedBy('category');
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Categories</SelectItem>
                    {categoriesByPlant.map(cat => (
                      <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* SubCategory filter */}
              <div className="space-y-2">
                <Label>Sub Category</Label>
                <Select
                  value={searchSubCategory}
                  onValueChange={(val) => {
                    setSearchSubCategory(val);
                    setSearchKeyword('');
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={
                      searchCategory === 'All'
                        ? 'Select Category first'
                        : subCategoriesByCategoryAndPlant.length === 0
                          ? 'No Sub Categories'
                          : 'All Sub Categories'
                    } />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Sub Categories</SelectItem>
                    {subCategoriesByCategoryAndPlant.map(sc => (
                      <SelectItem key={sc} value={sc}>{sc}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Search Button + Select All row */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              {/* Search Button */}
              <Button
                className="bg-blue-600 hover:bg-blue-700 text-white px-6"
                onClick={() => {
                  // Keyword mode
                  if (searchKeyword.trim()) {
                    setAppliedFilters({ keyword: searchKeyword.trim(), plantId: 'All', plantItemIds: null, category: 'All', subCategory: 'All', mode: 'keyword' });
                    return;
                  }
                  // Filter mode — Plant, Category and Sub Category are independent,
                  // freely combinable narrowing filters (AND together)
                  const mode = (searchPlant === 'All' && searchCategory === 'All' && searchSubCategory === 'All') ? null : 'filter';
                  setAppliedFilters({
                    keyword: '',
                    plantId: searchPlant,
                    plantItemIds: searchPlant === 'All' ? null : selectedPlantItemIds,
                    category: searchCategory,
                    subCategory: searchSubCategory,
                    mode
                  });
                }}
              >
                <Search className="h-4 w-4 mr-2" /> Search
              </Button>

              {/* Reset */}
              {(appliedFilters.mode !== null || filterLockedBy !== null) && (
                <Button
                  variant="ghost"
                  className="text-gray-500"
                  onClick={() => {
                    setSearchKeyword('');
                    setSearchPlant('All');
                    setSearchCategory('All');
                    setSearchSubCategory('All');
                    setFilterLockedBy(null);
                    setAppliedFilters({ keyword: '', plantId: 'All', plantItemIds: null, category: 'All', subCategory: 'All', mode: null });
                  }}
                >
                  <X className="h-4 w-4 mr-1" /> Reset
                </Button>
              )}

              {/* Select All / Deselect All */}
              <Button
                variant="outline"
                className={`ml-auto ${allFilteredSelected
                  ? "border-red-300 text-red-600 hover:bg-red-50"
                  : "border-blue-300 text-blue-600 hover:bg-blue-50"}`}
                onClick={handleSelectAll}
                disabled={filteredProducts.length === 0}
              >
                {allFilteredSelected ? (
                  <><X className="h-4 w-4 mr-2" /> Deselect All ({filteredProducts.length})</>
                ) : (
                  <><CheckCircle2 className="h-4 w-4 mr-2" /> Select All ({filteredProducts.length})</>
                )}
              </Button>
            </div>

            {af.mode === 'motorMatch' && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-800">
                Motors for <span className="font-semibold">{af.forName}</span>: {af.need?.text}. Add one to make a with-motor quotation, then Proceed.
              </div>
            )}

            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-4 py-3 text-left">Sno</th>
                    <th className="px-4 py-3 text-left">Image</th>
                    <th className="px-4 py-3 text-left">Product Category</th>
                    <th className="px-4 py-3 text-left">Product Code</th>
                    <th className="px-4 py-3 text-left">Price</th>
                    <th className="px-4 py-3 text-left">Unit</th>
                    <th className="px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {itemsLoading ? (
                    <tr><td colSpan={6} className="text-center py-10 text-gray-500">Loading products...</td></tr>
                  ) : filteredProducts.length === 0 ? (
                    <tr><td colSpan={6} className="text-center py-10 text-gray-500">No products found</td></tr>
                  ) : filteredProducts.map((p, idx) => (
                    <tr key={p._id} className="border-b last:border-0 hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">{idx + 1}</td>
                      <td className="px-4 py-3">
                        <div className="h-10 w-10 rounded border overflow-hidden bg-gray-100 flex items-center justify-center">
                          {getImageUrl(p.image) ? (
                            <img
                              src={getImageUrl(p.image)}
                              alt={p.name}
                              className="h-full w-full object-cover"
                              onError={(e) => { e.target.style.display='none'; e.target.nextSibling.style.display='flex'; }}
                            />
                          ) : null}
                          <div className="h-full w-full items-center justify-center text-gray-300" style={{display: getImageUrl(p.image) ? 'none' : 'flex'}}>
                            <Package className="h-5 w-5" />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-[280px]">
                        <ProductName item={p} />
                        {/* feature 73 part 2 (P4, P5): what power the machine needs */}
                        {!isMotorItem(p) && (needsText(p)
                          ? <div className="text-[11px] text-indigo-700 mt-0.5">{needsText(p)}</div>
                          : <div className="text-[11px] text-gray-400 mt-0.5">Power need not set</div>)}
                      </td>
                      <td className="px-4 py-3 text-gray-500">{p.code || '-'}</td>
                      <td className="px-4 py-3">
                        ₹{(p.mrp || 0).toLocaleString()}
                        {powerNeeds(p).some(isMotorNeed) && <div className="text-[10px] text-amber-700">without motor</div>}
                      </td>
                      <td className="px-4 py-3">{p.unit}</td>
                      <td className="px-4 py-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          className={selectedItems.find(i => i.id === p._id) ? "text-green-600 hover:text-red-500" : "text-blue-600"}
                          onClick={() => handleAddItem(p)}
                          title={selectedItems.find(i => i.id === p._id) ? "Click to unselect" : "Click to add"}
                        >
                          {selectedItems.find(i => i.id === p._id) ? <CheckCircle2 className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {selectedItems.length > 0 && (
          <div className="flex justify-end">
            <Button onClick={() => setStep('builder')} className="bg-blue-600" size="lg">
              Proceed with {selectedItems.length} items <ChevronRight className="h-4 w-4 ml-2" />
            </Button>
          </div>
        )}
      </div>
    );
  };

  const renderBuilder = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={() => setStep('product_selection')} className="gap-2">
          <ArrowLeft className="h-4 w-4" /> Back to selection
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Requirement For {leadData?.productRequired || 'Items'} (Lead #{leadData?.leadCode})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 text-left">Product Details</th>
                  <th className="px-4 py-3 text-center w-40">Unit Price</th>
                  <th className="px-4 py-3 text-center w-24">Qty</th>
                  <th className="px-4 py-3 text-center w-24">GST %</th>
                  <th className="px-4 py-3 text-right w-32">Amount</th>
                  <th className="px-4 py-3 text-center w-16"></th>
                </tr>
              </thead>
              <tbody>
                {selectedItems.map((item) => (
                  <tr key={item.id} className="border-b last:border-0">
                    <td className="px-4 py-4">
                      <div className="flex gap-3">
                        <div className="h-16 w-16 rounded border overflow-hidden bg-gray-50 flex-shrink-0 flex items-center justify-center">
                          {getImageUrl(item.image) ? (
                            <img src={getImageUrl(item.image)} alt={item.name} className="h-full w-full object-cover"
                              onError={(e) => { e.target.style.display='none'; e.target.nextSibling.style.display='flex'; }} />
                          ) : null}
                          <div className="h-full w-full items-center justify-center text-gray-300" style={{display: getImageUrl(item.image) ? 'none' : 'flex'}}>
                            <Package className="h-8 w-8" />
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          {/* Editable Item Name */}
                          {editingItemField?.id === item.id && editingItemField?.field === 'name' ? (
                            <Input
                              autoFocus
                              value={item.name}
                              onChange={(e) => handleUpdateItem(item.id, 'name', e.target.value)}
                              onBlur={() => setEditingItemField(null)}
                              className="h-7 text-sm font-bold mb-1"
                            />
                          ) : (
                            <div className="flex items-center gap-1 group">
                              <span className="font-bold text-gray-900">{item.name}</span>
                              {provisionalNote(item) && (
                                <span title={provisionalNote(item)} className="text-[10px] font-semibold rounded-full border px-1.5 py-0.5 bg-amber-50 text-amber-700 border-amber-200 whitespace-nowrap">Price provisional</span>
                              )}
                              <button onClick={() => setEditingItemField({id: item.id, field: 'name'})}
                                className="opacity-0 group-hover:opacity-100 text-orange-400 hover:text-orange-600 transition-opacity" title="Edit name">
                                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                              </button>
                            </div>
                          )}
                          {variantOf(item) && <div className="text-sm font-medium text-gray-700 truncate" title={variantOf(item)}>{variantOf(item)}</div>}
                          <div className="text-xs text-gray-500">Code: {item.code}</div>
                          {/* feature 73 part 2 (P5, P6) */}
                          {needsText(item) && <div className="text-xs text-indigo-700">{needsText(item)}</div>}
                          {(() => {
                            const need = (lineMotorNotes[item.id]?.missing || []).find(n => n.hp || n.kw);
                            return need ? (
                              <Button variant="outline" size="sm" className="h-6 px-2 mt-1 text-[11px] border-blue-300 text-blue-700"
                                onClick={() => openMatchingMotors(item, need)} title={`Show the motors that fit: ${need.text}`}>
                                Matching motors
                              </Button>
                            ) : null;
                          })()}
                          {/* Editable Specs + Usage line (replaces description) */}
                          {(() => {
                            // Build default spec+usage text from DB data
                            const buildSpecUsageText = (it) => {
                              const specParts = (it.specifications || []).map(s => `${s.key}: ${s.value}`);
                              const apps = it.applications || it.features || [];
                              if (apps.length > 0) specParts.push(`Usage: ${apps[0]}`);
                              return specParts.join(' | ');
                            };
                            // Initialize specUsageText from item if not yet set
                            const currentText = item.specUsageText !== undefined
                              ? item.specUsageText
                              : buildSpecUsageText(item);
                            return editingItemField?.id === item.id && editingItemField?.field === 'specUsageText' ? (
                              <textarea
                                autoFocus
                                value={currentText}
                                onChange={(e) => handleUpdateItem(item.id, 'specUsageText', e.target.value)}
                                onBlur={() => setEditingItemField(null)}
                                rows={2}
                                className="mt-1 w-full text-xs border border-gray-300 rounded px-2 py-1 resize-none focus:outline-none focus:border-blue-400"
                              />
                            ) : (
                              <div className="flex items-start gap-1 group mt-0.5">
                                <span className="text-xs text-gray-500">
                                  {currentText || <em className="text-gray-300 italic">No specs/usage</em>}
                                </span>
                                <button
                                  onClick={() => {
                                    if (item.specUsageText === undefined) {
                                      handleUpdateItem(item.id, 'specUsageText', buildSpecUsageText(item));
                                    }
                                    setEditingItemField({id: item.id, field: 'specUsageText'});
                                  }}
                                  className="opacity-0 group-hover:opacity-100 text-orange-400 hover:text-orange-600 transition-opacity flex-shrink-0 mt-0.5" title="Edit specs/usage">
                                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                                </button>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        type="number"
                        value={item.price}
                        onChange={(e) => handleUpdateItem(item.id, 'price', parseFloat(e.target.value) || 0)}
                        onBlur={() => handlePriceBlur(item)}
                        min={item.salePrice || undefined}
                        className="h-11 text-center text-base font-semibold w-full"
                      />
                      {item.salePrice > 0 && (
                        <div className="text-[10px] text-gray-400 mt-1 text-center">MSP: ₹{Number(item.salePrice).toLocaleString()}</div>
                      )}
                      {lineMotorNotes[item.id] && (
                        <div className={`text-[11px] mt-1 text-center font-medium ${lineMotorNotes[item.id].missing.length ? 'text-amber-700' : 'text-green-700'}`}>{lineMotorNotes[item.id].text}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        type="number"
                        value={item.quantity}
                        onChange={(e) => handleUpdateItem(item.id, 'quantity', parseInt(e.target.value) || 0)}
                        className="h-8 text-center"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        type="number"
                        value={item.gst}
                        onChange={(e) => handleUpdateItem(item.id, 'gst', parseInt(e.target.value) || 0)}
                        className="h-8 text-center"
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      ₹{(item.price * item.quantity * (1 + item.gst / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500" onClick={() => handleRemoveItem(item.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
                {/* Additional Charges rows in builder (with X remove button) */}
                {additionalCharges.map((charge) => (
                  <tr key={charge.id} className="border-b last:border-0 bg-orange-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-orange-600 bg-orange-100 px-2 py-0.5 rounded">S</span>
                        <span className="font-bold text-gray-800">{charge.name}</span>
                        <button onClick={() => setAdditionalCharges(prev => prev.filter(c => c.id !== charge.id))}
                          className="text-red-400 hover:text-red-600 ml-1" title="Remove">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Input type="number" value={charge.price}
                        onChange={(e) => setAdditionalCharges(prev => prev.map(c => c.id === charge.id ? {...c, price: parseFloat(e.target.value)||0} : c))}
                        className="h-8 text-center" />
                    </td>
                    <td className="px-4 py-3 text-center text-gray-400">-</td>
                    <td className="px-4 py-3">
                      <Input type="number" value={charge.gst ?? 18}
                        onChange={(e) => setAdditionalCharges(prev => prev.map(c => c.id === charge.id ? {...c, gst: parseFloat(e.target.value)||0} : c))}
                        className="h-8 text-center" />
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      ₹{(charge.price * (1 + (charge.gst ?? 18) / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td></td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-gray-50 font-bold">
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-right text-lg">Total Amount:</td>
                  <td className="px-4 py-3 text-right text-lg text-blue-600">
                    ₹{(
                      selectedItems.reduce((acc, item) => acc + (item.price * item.quantity * (1 + item.gst / 100)), 0) +
                      additionalCharges.reduce((acc, c) => acc + c.price * (1 + (c.gst ?? 18) / 100), 0)
                    ).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* ─── Additional Service Charges Selector ─────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-bold">Additional Charges</CardTitle>
            <Button size="sm" variant="outline" className="gap-1 text-orange-600 border-orange-200 hover:bg-orange-50"
              onClick={() => {
                const init = {};
                ALL_SERVICE_CHARGES.forEach(c => { init[c.id] = !!additionalCharges.find(x => x.id === c.id); });
                setChargePickerChecked(init);
                setShowChargesPicker(true);
              }}>
              <Plus className="h-4 w-4" /> Add Additional Charges
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {additionalCharges.length === 0 ? (
            <p className="text-sm text-gray-400 italic">No charges selected. Click "Add Additional Charges" to select.</p>
          ) : (
            additionalCharges.map((charge) => (
              <div key={charge.id} className="flex items-center gap-3 bg-orange-50 border border-orange-100 rounded-md p-3">
                <span className="text-xs font-black text-orange-600 bg-orange-100 px-2 py-0.5 rounded">S</span>
                <span className="flex-1 text-sm font-bold text-gray-800">{charge.name}</span>
                <span className="text-sm text-gray-500">₹{charge.price.toLocaleString()} <span className="text-xs text-orange-600 font-semibold">+ {charge.gst ?? 18}% GST</span></span>
                <button onClick={() => setAdditionalCharges(prev => prev.filter(c => c.id !== charge.id))}
                  className="text-red-400 hover:text-red-600 ml-1" title="Remove">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Charges Picker Modal */}
      {showChargesPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4 max-h-[70vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h3 className="text-lg font-bold">Select Service Charges</h3>
              <button onClick={() => setShowChargesPicker(false)} className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-4 space-y-3">
              <div className="flex items-center gap-2 mb-2">
                <input type="checkbox" id="charge-select-all"
                  checked={ALL_SERVICE_CHARGES.every(c => chargePickerChecked[c.id])}
                  onChange={(e) => {
                    const val = e.target.checked;
                    const next = {};
                    ALL_SERVICE_CHARGES.forEach(c => { next[c.id] = val; });
                    setChargePickerChecked(next);
                  }}
                  className="h-4 w-4 rounded border-gray-300 text-orange-500" />
                <label htmlFor="charge-select-all" className="text-sm font-semibold text-gray-700 cursor-pointer">Select All</label>
              </div>
              {ALL_SERVICE_CHARGES.map(c => (
                <div key={c.id} className="flex items-center gap-3 p-3 rounded-lg border border-gray-100 hover:bg-orange-50 cursor-pointer"
                  onClick={() => setChargePickerChecked(prev => ({ ...prev, [c.id]: !prev[c.id] }))}>
                  <input type="checkbox" checked={!!chargePickerChecked[c.id]} onChange={() => {}}
                    className="h-4 w-4 rounded border-gray-300 text-orange-500 flex-shrink-0" />
                  <span className="flex-1 text-sm text-gray-800">{c.name}</span>
                  <span className="text-sm font-bold text-gray-600">₹{c.price.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              ))}
            </div>
            <div className="px-6 py-4 border-t flex justify-end gap-3">
              <Button variant="outline" onClick={() => setShowChargesPicker(false)}>Cancel</Button>
              <Button className="bg-green-600 hover:bg-green-700"
                onClick={() => {
                  const toAdd = ALL_SERVICE_CHARGES.filter(c => chargePickerChecked[c.id] && !additionalCharges.find(x => x.id === c.id));
                  const toRemove = ALL_SERVICE_CHARGES.filter(c => !chargePickerChecked[c.id]).map(c => c.id);
                  setAdditionalCharges(prev => [...prev.filter(x => !toRemove.includes(x.id)), ...toAdd]);
                  setShowChargesPicker(false);
                }}>
                Apply
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Terms & Conditions Selector ─────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-bold">Terms &amp; Conditions</CardTitle>
            <Button
              size="sm"
              variant="outline"
              className="gap-1 text-blue-600 border-blue-200 hover:bg-blue-50"
              onClick={() => {
                const init = {};
                ALL_TERMS.forEach(t => { init[t.id] = false; });
                setTermPickerChecked(init);
                setShowTermsPicker(true);
              }}
            >
              <Plus className="h-4 w-4" /> Add Terms &amp; Conditions
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {selectedTerms.length === 0 ? (
            <p className="text-sm text-gray-400 italic">No terms selected. Click "Add Terms &amp; Conditions" to select.</p>
          ) : (
            selectedTerms.map((t, idx) => (
              <div key={t.id} className="flex items-start gap-3 bg-gray-50 border border-gray-200 rounded-md p-3">
                <span className="text-xs font-bold text-gray-500 mt-0.5 min-w-[20px]">{idx + 1}.</span>
                <div className="flex-1 text-sm">
                  <span className="font-bold text-gray-800">{t.heading}: </span>
                  <span className="text-gray-600">{t.text}</span>
                </div>
                <button
                  onClick={() => setSelectedTerms(prev => prev.filter(x => x.id !== t.id))}
                  className="text-red-400 hover:text-red-600 ml-2 mt-0.5 flex-shrink-0"
                  title="Remove"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Terms Picker Modal */}
      {showTermsPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl mx-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h3 className="text-lg font-bold">Select Terms &amp; Conditions</h3>
              <button onClick={() => setShowTermsPicker(false)} className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-4 space-y-3">
              <div className="flex items-center gap-2 mb-2">
                <input
                  type="checkbox"
                  id="tc-select-all"
                  checked={ALL_TERMS.every(t => termPickerChecked[t.id])}
                  onChange={(e) => {
                    const val = e.target.checked;
                    const next = {};
                    ALL_TERMS.forEach(t => { next[t.id] = val; });
                    setTermPickerChecked(next);
                  }}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600"
                />
                <label htmlFor="tc-select-all" className="text-sm font-semibold text-gray-700 cursor-pointer">Select All</label>
              </div>
              {ALL_TERMS.map(t => (
                <div key={t.id} className="flex items-start gap-3 p-3 rounded-lg border border-gray-100 hover:bg-blue-50 cursor-pointer"
                  onClick={() => setTermPickerChecked(prev => ({ ...prev, [t.id]: !prev[t.id] }))}
                >
                  <input
                    type="checkbox"
                    checked={!!termPickerChecked[t.id]}
                    onChange={() => {}}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 mt-0.5 flex-shrink-0"
                  />
                  <div className="text-sm">
                    <span className="font-bold text-gray-800">{t.heading}: </span>
                    <span className="text-gray-600">{t.text}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="px-6 py-4 border-t flex justify-end gap-3">
              <Button variant="outline" onClick={() => setShowTermsPicker(false)}>Cancel</Button>
              <Button
                className="bg-blue-600 hover:bg-blue-700"
                onClick={() => {
                  const toAdd = ALL_TERMS.filter(t => termPickerChecked[t.id] && !selectedTerms.find(x => x.id === t.id));
                  setSelectedTerms(prev => [...prev, ...toAdd]);
                  setShowTermsPicker(false);
                }}
              >
                Add Selected Terms
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Additional Notes Selector ───────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-bold">Additional Notes</CardTitle>
            <Button
              size="sm"
              variant="outline"
              className="gap-1 text-blue-600 border-blue-200 hover:bg-blue-50"
              onClick={() => {
                const init = {};
                ALL_ADDITIONAL_NOTES.forEach((_, i) => { init[i] = false; });
                setNotePickerChecked(init);
                setShowNotesPicker(true);
              }}
            >
              <Plus className="h-4 w-4" /> Select Additional Notes
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {selectedNotes.length === 0 ? (
            <p className="text-sm text-gray-400 italic">No notes selected. Click "Select Additional Notes" to add.</p>
          ) : (
            selectedNotes.map((note, idx) => (
              <div key={idx} className="flex items-start gap-3 bg-gray-50 border border-gray-200 rounded-md p-3">
                <span className="text-xs font-bold text-gray-500 mt-0.5 min-w-[20px]">{idx + 1}.</span>
                <span className="flex-1 text-sm text-gray-700">{note}</span>
                <button
                  onClick={() => setSelectedNotes(prev => prev.filter((_, i) => i !== idx))}
                  className="text-red-400 hover:text-red-600 ml-2 mt-0.5 flex-shrink-0"
                  title="Remove"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={() => { persistQuotationSnapshot(); setStep('preview'); }} className="bg-green-600 hover:bg-green-700" size="lg">
          Preview Quotation <FileText className="h-4 w-4 ml-2" />
        </Button>
      </div>

      {/* Notes Picker Modal */}
      {showNotesPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4 max-h-[70vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h3 className="text-lg font-bold">Select Additional Notes</h3>
              <button onClick={() => setShowNotesPicker(false)} className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-4 space-y-3">
              <div className="flex items-center gap-2 mb-2">
                <input
                  type="checkbox"
                  id="note-select-all"
                  checked={ALL_ADDITIONAL_NOTES.every((_, i) => notePickerChecked[i])}
                  onChange={(e) => {
                    const val = e.target.checked;
                    const next = {};
                    ALL_ADDITIONAL_NOTES.forEach((_, i) => { next[i] = val; });
                    setNotePickerChecked(next);
                  }}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600"
                />
                <label htmlFor="note-select-all" className="text-sm font-semibold text-gray-700 cursor-pointer">Select All</label>
              </div>
              {ALL_ADDITIONAL_NOTES.map((note, i) => (
                <div key={i} className="flex items-start gap-3 p-3 rounded-lg border border-gray-100 hover:bg-blue-50 cursor-pointer"
                  onClick={() => setNotePickerChecked(prev => ({ ...prev, [i]: !prev[i] }))}
                >
                  <input
                    type="checkbox"
                    checked={!!notePickerChecked[i]}
                    onChange={() => {}}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 mt-0.5 flex-shrink-0"
                  />
                  <span className="text-sm text-gray-700">{note}</span>
                </div>
              ))}
            </div>
            <div className="px-6 py-4 border-t flex justify-end gap-3">
              <Button variant="outline" onClick={() => setShowNotesPicker(false)}>Cancel</Button>
              <Button
                className="bg-blue-600 hover:bg-blue-700"
                onClick={() => {
                  const toAdd = ALL_ADDITIONAL_NOTES.filter((_, i) => notePickerChecked[i] && !selectedNotes.includes(ALL_ADDITIONAL_NOTES[i]));
                  setSelectedNotes(prev => [...prev, ...toAdd]);
                  setShowNotesPicker(false);
                }}
              >
                Add Selected Notes
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderPreview = () => {
    const itemsSubTotal = selectedItems.reduce((acc, item) => acc + (item.price * item.quantity), 0);
    const itemsGst = selectedItems.reduce((acc, item) => acc + (item.price * item.quantity * (item.gst / 100)), 0);
    const chargesSubTotal = additionalCharges.reduce((acc, c) => acc + c.price, 0);
    const chargesGst = additionalCharges.reduce((acc, c) => acc + c.price * ((c.gst ?? 18) / 100), 0);
    const subTotal = itemsSubTotal + chargesSubTotal;
    const totalGst = itemsGst + chargesGst;
    const totalAmount = subTotal + totalGst;
    // Feature 74: a heading saved as the automatic one (or empty) stays automatic, so later picks still update it.
    const saveHeading = () => {
      const v = String(headingDraft || '').replace(/\s+/g, ' ').trim();
      const auto = autoHeading(selectedItems, leadData?.productRequired);
      setCustomHeading(v && v.toUpperCase() !== auto.toUpperCase() ? v : '');
      setHeadingDraft(null);
    };

    return (
      <div className="space-y-6 pb-20">
        <div className="flex items-center justify-between sticky top-0 bg-white/80 backdrop-blur-md z-10 py-4 border-b">
          <Button variant="ghost" onClick={() => setStep('builder')} className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Back to builder
          </Button>
          <div className="flex gap-3">
            <Button variant="outline" onClick={generatePDF} className="gap-2">
              <Download className="h-4 w-4" /> Download
            </Button>
            <Button variant="outline" onClick={handlePrint} className="gap-2">
              <Printer className="h-4 w-4" /> Print
            </Button>
            <Button
              className="bg-blue-600 hover:bg-blue-700 gap-2"
              onClick={handleSendEmail}
              disabled={isSendingEmail}
            >
              {isSendingEmail ? "Sending..." : "Send Email"} <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* PDF Document Structure */}
        <div className="max-w-[210mm] mx-auto bg-white shadow-2xl p-0 overflow-hidden text-gray-800" ref={pdfRef}>
          {/* Main Container with Border */}
          <div className="border border-gray-400 m-4">
            {/* Header Section */}
            <div className="flex border-b border-gray-400">
              {/* Logo Column */}
              <div className="w-[18%] p-4 border-r border-gray-400 flex items-center justify-center">
                <img src={companyLogoUrl} alt="Logo" className="h-16 w-auto object-contain" />
              </div>
              {/* Address Column */}
              <div className="w-[52%] p-4 border-r border-gray-400 space-y-1 flex flex-col justify-center">
                <div className="text-xl font-serif font-bold tracking-tight text-black">{companyName}</div>
                <div className="text-[9px] font-bold text-gray-800 uppercase">MKT BY: Samtek Engineering and GIS Solution Pvt Ltd.</div>
                <div className="text-[9px] text-gray-600 leading-normal">
                  D-16 B S Road, Industrial Area, Near IMS College, Lal Kuan, Ghaziabad, Uttar Pradesh - 201001
                </div>
                <div className="text-[9px] text-gray-600">India</div>
              </div>
              {/* Contact Column */}
              <div className="w-[30%] p-3 text-[10px] flex flex-col justify-center space-y-[3px]">
                <div><span>Email: </span><span>{companyEmail || 'sales@samtekmachinery.com'}</span></div>
                <div><span>Mobile: </span><span>{companyMobile ? `+91-${companyMobile}` : '+91-7822813451'}</span></div>
                <div><span>Website: </span><span>{companyWebsite || 'https://samtekmachinery.com'}</span></div>
                {companyGst && (
                  <div><span className="font-bold">GST: </span><span className="font-bold">{companyGst}</span></div>
                )}
                {!companyGst && (
                  <div><span className="font-bold">GST: </span><span className="font-bold">09ABDCS1268B1ZJ</span></div>
                )}
              </div>
            </div>

            {/* To Section and Quo Details */}
            <div className="flex border-b border-gray-400">
              <div className="w-3/5 p-4 border-r border-gray-400 space-y-1">
                <div className="font-bold text-sm">To,</div>
                <div className="font-bold text-sm text-blue-900">{leadData?.contactPerson} ({leadData?.companyName || 'S.S. Enterprises'})</div>
                <div className="text-[10px] leading-relaxed">
                  <span className="font-bold">Address:</span> {leadData?.address}, {leadData?.city}, {leadData?.state} - {leadData?.pincode || '241204'}
                </div>
                <div className="text-[10px]"><span className="font-bold">Email:</span> {leadData?.email}</div>
                {realMobile(leadData?.mobile) && ( // F2: the line is left out when the lead has no number
                  <div className="text-[10px]"><span className="font-bold">Mobile:</span> {realMobile(leadData?.mobile)}</div>
                )}
                {leadData?.gstNumber && (
                  <div className="text-[10px]"><span className="font-bold">GST No:</span> {leadData.gstNumber}</div>
                )}
              </div>
              <div className="w-2/5">
                <table className="w-full h-full text-[10px]">
                  <tr className="border-b border-gray-400"><td className="p-2 border-r border-gray-400 font-bold bg-gray-50">Quotation No</td><td className="p-2 font-medium">: {getQuotationNo()}</td></tr>
                  <tr className="border-b border-gray-400"><td className="p-2 border-r border-gray-400 font-bold bg-gray-50">Quotation Date</td><td className="p-2 font-medium">: {new Date().toLocaleDateString('en-GB')}</td></tr>
                  <tr className="border-b border-gray-400"><td className="p-2 border-r border-gray-400 font-bold bg-gray-50">Valid Till</td><td className="p-2 font-medium">: {new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB')}</td></tr>
                  <tr><td className="p-2 border-r border-gray-400 font-bold bg-gray-50">Enquiry Ref ID</td><td className="p-2 font-medium">: {leadData?.leadCode || '3135580830'}</td></tr>
                </table>
              </div>
            </div>

            {/* Title Section */}
            <div className="py-6 text-center space-y-2">
              <div className="text-2xl font-black text-red-600 underline underline-offset-4 tracking-widest">QUOTATION</div>
              {/* Feature 74: the product / plant name; the pencil lets the salesperson write their own, Reset goes back */}
              {headingDraft !== null ? (
                <div className="flex items-center justify-center gap-2" data-html2canvas-ignore="true">
                  <Input autoFocus value={headingDraft} maxLength={200} className="max-w-md h-8 text-sm font-bold uppercase"
                    placeholder={autoHeading(selectedItems, leadData?.productRequired).toUpperCase() || 'QUOTATION'}
                    onChange={(e) => setHeadingDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveHeading();
                      if (e.key === 'Escape') setHeadingDraft(null);
                    }} />
                  <Button size="sm" className="h-8" onClick={saveHeading}>Save</Button>
                  <Button size="sm" variant="ghost" className="h-8" onClick={() => setHeadingDraft(null)}>Cancel</Button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 group">
                  <div className="text-lg font-bold text-blue-800 underline underline-offset-4 uppercase">{quotationHeading || leadData?.productRequired || 'QUOTATION'}</div>
                  <button type="button" data-html2canvas-ignore="true" onClick={() => setHeadingDraft(customHeading || quotationHeading)}
                    className="text-orange-400 hover:text-orange-600" title="Edit the heading">
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                  </button>
                  {customHeading && (
                    <button type="button" data-html2canvas-ignore="true" onClick={() => setCustomHeading('')}
                      className="text-xs text-gray-500 underline hover:text-gray-700" title="Back to the product / plant name">Reset to automatic</button>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 space-y-4">
              <div className="text-xs">
                <p className="font-bold">Dear Sir/Ma'am,</p>
                <p className="text-gray-600 mt-1">We are indeed thankful to you for referring us and evincing interest in our products. We studied your requirement carefully. Please find herewith our most exclusive and technically viable offer for your perusal and scrutiny. We are glad to submit our offer.</p>
              </div>

              {/* Items Table */}
              <div className="border border-gray-400 rounded-sm overflow-hidden">
                <table className="w-full text-[10px] text-center border-collapse">
                  <thead className="bg-blue-100 text-blue-900 font-bold uppercase border-b border-gray-400">
                    <tr>
                      <th className="px-2 py-3 border-r border-gray-400 w-10">Sl.</th>
                      <th className="px-4 py-3 border-r border-gray-400 text-left">Product Details</th>
                      <th className="px-2 py-3 border-r border-gray-400 w-24">Unit Price (INR)</th>
                      <th className="px-2 py-3 border-r border-gray-400 w-16">Qty</th>
                      <th className="px-2 py-3 border-r border-gray-400 w-16">GST %</th>
                      <th className="px-4 py-3 w-32 text-right">Total Amount (INR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedItems.map((item, idx) => (
                      <tr key={item.id} className="border-b border-gray-400 last:border-0 pdf-section pdf-product-row">
                        <td className="p-2 border-r border-gray-400 align-top font-bold">{idx + 1}</td>
                        <td className="p-4 border-r border-gray-400 text-left">
                          <div className="flex gap-4">
                            <div className="flex-1 space-y-2">
                              <div className="border-b pb-1">
                                <div className="text-sm font-bold text-blue-900">{item.name}</div>
                                {variantOf(item) && <div className="text-xs font-semibold text-gray-700">{variantOf(item)}</div>}
                              </div>
                              <div className="font-bold">Product Code: <span className="text-blue-600">{item.code || '-'}</span></div>
                              {(() => {
                                const buildSpecUsageText = (it) => {
                                  const specParts = (it.specifications || []).map(s => `${s.key}: ${s.value}`);
                                  const apps = it.applications || it.features || [];
                                  if (apps.length > 0) specParts.push(`Usage: ${apps[0]}`);
                                  return specParts.join(' | ');
                                };
                                const rawText = item.specUsageText !== undefined ? item.specUsageText : buildSpecUsageText(item);
                                if (!rawText) return null;
                                const lines = rawText.split(' | ').map(l => l.trim()).filter(Boolean);
                                return (
                                  <div className="text-[9px] text-gray-600 space-y-0.5 mt-1">
                                    {lines.map((line, i) => <div key={i}># {line}</div>)}
                                  </div>
                                );
                              })()}
                            </div>
                            <div className="w-24 h-24 border border-gray-200 rounded flex items-center justify-center p-1 shrink-0 bg-white overflow-hidden">
                              {getImageUrl(item.image) ? (
                                <img src={getImageUrl(item.image)} alt="Product" className="max-w-full max-h-full object-contain" onError={(e) => { e.target.style.display='none'; e.target.nextSibling.style.display='block'; }} />
                              ) : null}
                              <Package className="h-8 w-8 text-gray-200" style={{display: getImageUrl(item.image) ? 'none' : 'block'}} />
                            </div>
                          </div>
                        </td>
                        <td className="p-2 border-r border-gray-400 align-top">
                          <div className="border border-gray-300 p-1 rounded font-bold">₹{item.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                          <div className="text-[8px] text-gray-400 mt-1 italic">Per Piece</div>
                          {lineMotorNotes[item.id] && <div className="text-[8px] text-gray-700 font-semibold mt-0.5">{lineMotorNotes[item.id].text}</div>}
                        </td>
                        <td className="p-2 border-r border-gray-400 align-top">
                          <div className="font-bold">{item.quantity}</div>
                          <div className="text-[8px] text-gray-400 mt-1 italic">Piece</div>
                        </td>
                        <td className="p-2 border-r border-gray-400 align-top font-bold">{item.gst}%</td>
                        <td className="p-2 align-top text-right font-black">₹{(item.price * item.quantity * (1 + item.gst / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      </tr>
                    ))}
                    {additionalCharges.map((charge, idx) => (
                      <tr key={charge.id} className="border-b border-gray-400 pdf-section">
                        <td className="p-2 border-r border-gray-400 align-top font-bold text-orange-600">S</td>
                        <td className="p-4 border-r border-gray-400 text-left">
                          <div className="text-sm font-bold text-blue-900">{charge.name}</div>
                        </td>
                        <td className="p-2 border-r border-gray-400 align-top">
                          <div className="border border-gray-300 p-1 rounded font-bold">₹{charge.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        </td>
                        <td className="p-2 border-r border-gray-400 align-top text-center font-bold text-gray-400">-</td>
                        <td className="p-2 border-r border-gray-400 align-top font-bold">{charge.gst ?? 18}%</td>
                        <td className="p-2 align-top text-right font-black">₹{(charge.price * (1 + (charge.gst ?? 18) / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals Section */}
              <div className="flex justify-end pdf-section">
                <div className="w-1/2">
                  <table className="w-full text-[10px] font-bold">
                    <tr>
                      <td className="p-2 text-right text-gray-500">Total Gross Amount</td>
                      <td className="p-2 text-right w-32 border-l border-gray-200">₹{subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    <tr className="border-y border-gray-200">
                      <td className="p-2 text-right text-gray-500">GST</td>
                      <td className="p-2 text-right border-l border-gray-200">₹{totalGst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    <tr className="bg-gray-50">
                      <td className="p-2 text-right text-blue-900 text-sm font-black">Net Amount (Round Off)</td>
                      <td className="p-2 text-right text-blue-900 text-sm font-black border-l border-gray-200">₹{Math.round(totalAmount).toLocaleString('en-IN')}</td>{/* F26: really rounded, as the row says */}
                    </tr>
                  </table>
                  <div className="bg-green-700 text-white p-2 text-right text-[11px] font-black italic uppercase tracking-wider rounded-b">
                    {numberToWords(Math.round(totalAmount))}
                  </div>
                </div>
              </div>

              {/* Conditions Sections */}
              <div className="space-y-4 pt-4 pb-10">
                {selectedTerms.length > 0 && (
                  <div className="border border-gray-300 pdf-section">
                    <div className="bg-blue-100 p-2 text-[10px] font-black border-b border-gray-300 uppercase tracking-widest text-blue-900">TERMS &amp; CONDITIONS</div>
                    <div className="p-4 text-[10px] text-gray-600 leading-relaxed">
                      {selectedTerms.map((t, idx) => (
                        <div key={t.id} className="mb-1">
                          <span className="font-bold text-gray-800">{idx + 1}. {t.heading}: </span>
                          <span className="italic">{t.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {selectedTerms.length === 0 && (
                  <div className="border border-gray-300 pdf-section">
                    <div className="bg-blue-100 p-2 text-[10px] font-black border-b border-gray-300 uppercase tracking-widest text-blue-900">TERMS &amp; CONDITIONS</div>
                    <div className="p-4 text-[10px] text-gray-500 italic">Not Applicable</div>
                  </div>
                )}
                {selectedNotes.length > 0 && (
                  <div className="border border-gray-300 pdf-section">
                    <div className="bg-blue-100 p-2 text-[10px] font-black border-b border-gray-300 uppercase tracking-widest text-blue-900">ADDITIONAL NOTE</div>
                    <div className="p-4 text-[10px] text-gray-600 leading-relaxed italic">
                      {selectedNotes.map((note, idx) => <div key={idx} className="mb-1">{idx + 1}. {note}</div>)}
                    </div>
                  </div>
                )}
                {selectedNotes.length === 0 && (
                  <div className="border border-gray-300 pdf-section">
                    <div className="bg-blue-100 p-2 text-[10px] font-black border-b border-gray-300 uppercase tracking-widest text-blue-900">ADDITIONAL NOTE</div>
                    <div className="p-4 text-[10px] text-gray-500 italic">Not Applicable</div>
                  </div>
                )}
                <div className="border border-gray-300 pdf-section">
                  <div className="bg-blue-100 p-2 text-[10px] font-black border-b border-gray-300 uppercase tracking-widest text-blue-900">BANK DETAILS</div>
                  <div className="p-4 text-[10px] font-bold text-gray-700 space-y-1">
                    <p>NAME OF COMPANY - {companyBankDetails.companyName}</p>
                    {companyBankDetails.bankName && <p>BANK NAME - {companyBankDetails.bankName}</p>}
                    <p>ACCOUNT NUMBER - {companyBankDetails.accountNumber}</p>
                    <p>IFSC CODE - {companyBankDetails.ifsc}</p>
                    <p>BRANCH - {companyBankDetails.branch}</p>
                  </div>
                </div>
              </div>

              {/* Final Message and Signs */}
              <div className="pt-10 border-t border-gray-200 pb-12 pdf-section">
                <p className="text-[10px] text-gray-600 text-center italic">Thank you again for showing your interest with our company. We expect a healthy and long-term relationship with you. Early revert from your side will be highly appreciated. Please feel free to ask your queries.</p>
                <div className="flex justify-between items-end mt-12">
                  <div className="space-y-1">
                    <div className="font-black text-sm text-blue-900">Thanks &amp; Regards</div>
                    <div className="text-[11px] font-bold">{loggedInUser?.fullName || companyName}</div>
                    {loggedInUser?.email && <div className="text-[10px] text-gray-500">Email: {loggedInUser.email}</div>}
                    {loggedInUser?.mobile && <div className="text-[10px] text-gray-500">Mobile: {loggedInUser.mobile}</div>}
                  </div>
                  <div className="text-center relative">
                    <div className="font-black text-sm text-blue-900 mb-2">Authorized Signatory</div>
                    {companyStampUrl ? (
                      <div className="w-32 h-24 flex items-center justify-center">
                        <img src={companyStampUrl} alt="Company Stamp" className="max-w-full max-h-full object-contain opacity-90" crossOrigin="anonymous" onError={(e) => { e.target.style.display='none'; }} />
                      </div>
                    ) : (
                      <div className="w-32 h-24 border-2 border-dashed border-gray-300 rounded flex items-center justify-center">
                        <span className="text-[9px] text-gray-400 italic text-center px-1">Stamp not uploaded</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
          {/* Main Page Footer - Dynamic Social Links */}
          <div className="bg-white border-t border-gray-200 py-4 px-6">
            {companySocialLinks.length > 0 ? (
              <div className="grid grid-cols-3 gap-4 text-[9px] font-bold text-blue-900 uppercase text-center">
                {companySocialLinks.map((link, idx) => (
                  <div key={idx} className="flex items-center justify-center gap-1.5">
                    {getSocialIcon(link.type)}
                    <span className="truncate">{link.url.replace(/^https?:\/\/(www\.)?/, '').replace(/^mailto:/, '')}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  const renderPriceListPreview = () => {
    const category = selectedPriceListCategory;
    if (!category) return null;

    const products = category.products || [];
    const firstProduct = products[0] || {};
    // Feature 73: columns, the line above the table, the tick box and the price label from today's Product Master /
    // Motor Master fields and the company's format (a shared value once above, a differing one as a column).
    const pl = buildPriceList(products, listFormat || priceListFormatResponse || DEFAULT_FORMAT); // feature 75: this list's switches first
    const plImage = pl.image ? getImageUrl(pl.image) : null;
    const [priceWord, priceNote] = pl.priceLabel === 'PRICE' ? ['PRICE', ''] : ['PRICE', '(WITHOUT MOTOR)'];

    return (
      <div className="space-y-6 pb-20">
        <div className="flex items-center justify-between sticky top-0 bg-white/80 backdrop-blur-md z-10 py-4 border-b">
          <Button variant="ghost" onClick={() => setStep('price_list_selection')} className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Back to selection
          </Button>
          <div className="flex gap-3">
            {/* Feature 75: everyone — this list, my default, and (Sales Head) the company's */}
            {priceListFormatResponse && (
              <Button variant="outline" onClick={() => setShowPriceListFormat(true)} className="gap-2" title="Which product fields this price list shows">
                <Settings2 className="h-4 w-4" /> Price List Format{listFormat ? ' (changed)' : ''}
              </Button>
            )}
            <Button variant="outline" onClick={generatePDF} className="gap-2">
              <Download className="h-4 w-4" /> Download
            </Button>
            <Button variant="outline" onClick={handlePrint} className="gap-2">
              <Printer className="h-4 w-4" /> Print
            </Button>
            <Button
              className="bg-blue-600 hover:bg-blue-700 gap-2"
              onClick={handleSendEmail}
              disabled={isSendingEmail}
            >
              {isSendingEmail ? "Sending..." : "Send Email"} <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Feature 73: things to check, on the screen only (outside the PDF). */}
        {pl.warnings.length > 0 && (
          <div className="max-w-[210mm] mx-auto rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 space-y-1">
            {pl.warnings.map((w) => <p key={w}>{w}</p>)}
          </div>
        )}
        <PriceListFormatModal open={showPriceListFormat} onOpenChange={setShowPriceListFormat} format={priceListFormatResponse}
          current={listFormat} onApply={setListFormat} />

        {/* Price List PDF Document Structure */}
        <div className="max-w-[210mm] mx-auto bg-white shadow-2xl p-0 overflow-hidden border" ref={pdfRef}>
          {/* Blue Header Bar */}
          <div className="bg-blue-800 text-white p-4 flex justify-between items-center">
            <div className="flex items-center gap-4">
              <div className="bg-white p-1 rounded">
                <img src={companyLogoUrl} alt="Samtek Logo" className="h-12 w-auto object-contain" />
              </div>
              <div>
                <div className="text-2xl font-black tracking-tight">{companyName.toUpperCase()}</div>
                <div className="text-[10px] opacity-80">Mkt By : Samtek Engineering And GIS Solutions Pvt Ltd</div>
              </div>
            </div>
          </div>

          {/* Orange & Blue Sub Header */}
          <div className="flex mt-1">
            <div className="bg-orange-500 text-white px-8 py-2 font-bold flex items-center justify-center">
              SINCE 2013
            </div>
            <div className="bg-blue-800 text-white flex-1 py-2 px-6 font-bold flex items-center justify-center text-center uppercase tracking-wide">
              {category.subCategory}
            </div>
          </div>

          <div className="p-8">
            {/* Description Lines */}
            <div className="text-blue-800 font-bold space-y-1 mb-8 text-sm">
              {(firstProduct.description || '').split('\n').map((line, i) => (
                <p key={i}>{line}</p>
              ))}
              {/* Feature 73: what every product in this list shares */}
              {pl.header.length > 0 && (
                <p className="pt-1">- {pl.header.map((h) => `${h.label.toUpperCase()}: ${h.value}`).join(' · ')}</p>
              )}
            </div>

            {/* Main Content: Machine Image and Features */}
            <div className="grid grid-cols-5 gap-8 items-start mb-8">
              <div className="col-span-1">
                <div className="relative mb-6">
                  {/* Dynamic anniversary badge — year auto-increments each year */}
                  {(() => {
                    const FOUNDED_YEAR = 2013;
                    const yearsOfExcellence = new Date().getFullYear() - FOUNDED_YEAR;
                    return (
                      <div className="relative w-full aspect-square flex items-center justify-center">
                        <img src="/anniversary_badge.png" alt={`${yearsOfExcellence} Years Anniversary`} className="w-full h-auto absolute inset-0" />
                        <div className="relative z-10 flex flex-col items-center justify-center" style={{ marginTop: '-8%' }}>
                          <span className="font-black text-white leading-none" style={{ fontSize: 'clamp(28px, 8vw, 48px)', textShadow: '0 2px 4px rgba(0,0,0,0.4)' }}>
                            {yearsOfExcellence}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Checklist */}
                {pl.ticks.length > 0 && <div className="border-2 border-blue-600 rounded-xl p-4 space-y-2">
                  {pl.ticks.map((feature, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs font-bold text-blue-800">
                      <CheckCircle2 className="h-3 w-3 text-blue-600 shrink-0" />
                      <span>{feature}</span>
                    </div>
                  ))}
                </div>}
              </div>

              <div className="col-span-4 flex justify-center">
                {plImage && <img src={plImage} alt={category.subCategory} className="max-h-[350px] w-auto object-contain" />}
              </div>
            </div>

            <div className="text-blue-800 font-black mb-4">18% GST EXTRA</div>

            {/* Price Table */}
            <div className="rounded-lg overflow-hidden border-2 border-blue-800">
              <table className="w-full text-sm">
                <thead className="bg-blue-800 text-white">
                  <tr>
                    {pl.columns.map((col) => (
                      <th key={col.key} className="px-4 py-3 text-center border-r border-blue-700 uppercase">
                        {col.label}
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right">{priceWord}{priceNote && <><br /><span className="text-[10px] font-normal">{priceNote}</span></>}</th>
                  </tr>
                </thead>
                <tbody>
                  {pl.rows.map(({ product: p, cells }, idx) => (
                    <tr key={p._id || idx} className={`${idx % 2 === 0 ? "bg-orange-500 text-white" : "bg-white text-blue-800"} pdf-section`}>
                      {pl.columns.map((col) => (
                        <td key={col.key} className="px-4 py-2 text-center font-bold border-r border-white/20 uppercase">
                          {cells[col.key] || '—'}
                        </td>
                      ))}
                      <td className="px-4 py-2 text-right font-black">{priceOf(p).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Contact Footer — Dynamic based on company social links */}
            <div className="mt-10 pt-6 border-t border-gray-200 pdf-section">
              {/* Only show if there are social links */}
              {companySocialLinks.length > 0 && (
                <div className="grid grid-cols-3 gap-6 mb-6">
                  {companySocialLinks.map((link, idx) => (
                    <div key={idx} className="flex items-center justify-center gap-2 text-blue-900 font-bold text-xs">
                      {getSocialIcon(link.type)}
                      <span className="truncate">{link.url.replace(/^https?:\/\/(www\.)?/, '').replace(/^mailto:/, '')}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Fallback: Show mobile and website if no social links */}
              {companySocialLinks.length === 0 && (companyMobile || companyWebsite) && (
                <div className="flex justify-center gap-10 mb-6">
                  {companyMobile && (
                    <div className="flex items-center gap-2 text-blue-900 font-bold text-sm">
                      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-green-500 shrink-0"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>
                      <span>+91 {companyMobile}</span>
                    </div>
                  )}
                  {companyWebsite && (
                    <div className="flex items-center gap-2 text-blue-900 font-bold text-sm">
                      <svg viewBox="0 0 24 24" className="w-5 h-5 text-blue-500 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
                      <span>{companyWebsite}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Address bar */}
              <div className="bg-orange-500 text-white text-xs font-bold px-4 py-2 rounded text-center">
                <span className="font-black">ADDRESS :-</span> {companyData.address || 'D-16, BS Road Industrial Area, Near IMS College, Lal Kuan, Ghaziabad-201009'}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="container mx-auto px-4 py-8 bg-gray-50 min-h-screen">
      <Card className="mb-8 border-none shadow-none bg-transparent">
        <CardContent className="p-0">
          <div className="flex items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-4">
              <div className="bg-blue-600 p-3 rounded-2xl shadow-blue-200 shadow-xl">
                <ShoppingCart className="h-8 w-8 text-white" />
              </div>
              <div>
                <h2 className="text-3xl font-black text-gray-800 tracking-tight">Generate Quotation</h2>
                <p className="text-gray-500 font-medium">Create and send professional quotes to your leads</p>
              </div>
            </div>
            {leadId && (
              <Button variant="outline" size="sm" onClick={() => setIsQuotationHistoryOpen(true)}>
                <History className="h-4 w-4 mr-2" /> View All Quotations
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {leadId && (
        <QuotationHistoryModal
          leadId={leadId}
          leadCode={leadData?.leadCode}
          open={isQuotationHistoryOpen}
          onOpenChange={setIsQuotationHistoryOpen}
        />
      )}

      {step === 'select_type' && renderSelectType()}
      {step === 'price_list_selection' && renderPriceListSelection()}
      {step === 'product_selection' && renderProductSelection()}
      {step === 'builder' && renderBuilder()}
      {step === 'preview' && renderPreview()}
      {step === 'price_list_preview' && renderPriceListPreview()}
    </div>
  );
};

export default Quotation;
