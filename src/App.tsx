import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Calculator,
  Trash2,
  Download,
  FileText,
  Table as TableIcon,
  Sun,
  Moon,
  Play,
  ChevronDown,
  Printer,
  FileSpreadsheet,
  Plus,
  Smartphone,
  History,
  Bookmark,
  RotateCcw,
  X,
  Clock,
  Save,
  Check,
  Menu,
  Share2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { cn } from './lib/utils';

// Types for table rows
interface CalculationRow {
  id: string;
  original: number;
  adjustment: string;
  final: number;
  price: number | null;
  index: number;
}

// Type for saved sessions / presets
interface CalculationSession {
  id: string;
  title: string;
  timestamp: string;
  inputText: string;
  defaultAdjustment: string;
  multiplier: string;
  itemCount: number;
  totalFinalWeight: number;
  totalPrice: number;
}

export default function App() {
  // --- State ---
  const [inputText, setInputText] = useState('');
  const [defaultAdjustment, setDefaultAdjustment] = useState<string>('-');
  const [multiplier, setMultiplier] = useState<string>('');
  const [rows, setRows] = useState<CalculationRow[]>([]);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark';
    }
    return false;
  });
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);

  // --- Session History & Menu State ---
  const [sessions, setSessions] = useState<CalculationSession[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('proweightcalc_sessions');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error('Failed to parse sessions history:', e);
        }
      }
    }
    return [];
  });
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [showMenuDrawer, setShowMenuDrawer] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showNewConfirmModal, setShowNewConfirmModal] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showMenuExportMenu, setShowMenuExportMenu] = useState(false);
  const [showHistoryExportMenu, setShowHistoryExportMenu] = useState(false);
  const [openSessionExportId, setOpenSessionExportId] = useState<string | null>(null);

  // --- Refs ---
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);

  // --- PWA Installation Listener ---
  useEffect(() => {
    // Check if app is already installed & running in standalone mode
    if (typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstallable(false);
      return;
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    const handleAppInstalled = () => {
      setIsInstallable(false);
      setDeferredPrompt(null);
      showToast('App installed successfully!');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallPWA = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstallable(false);
      setDeferredPrompt(null);
    }
  };

  // --- Theme Effect ---
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  // --- Sync Scrolling ---
  const handleScroll = () => {
    if (textareaRef.current && lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  // --- Parsing & Calculation ---
  const applyCalculations = () => {
    const lines = inputText.trim().split('\n');
    const newRows: CalculationRow[] = [];
    let hasValid = false;

    const baseAdj = parseFloat(defaultAdjustment) || 0;
    const hasMult = multiplier.trim() !== '' && !isNaN(parseFloat(multiplier));
    const baseMult = hasMult ? parseFloat(multiplier) : null;

    lines.forEach((line, idx) => {
      const val = parseFloat(line.trim());
      if (isNaN(val)) return;
      hasValid = true;

      const final = val + baseAdj;
      const price = baseMult !== null ? final * baseMult : null;

      newRows.push({
        id: Math.random().toString(36).substring(2, 9),
        original: val,
        adjustment: defaultAdjustment || '0',
        final,
        price,
        index: idx + 1
      });
    });

    if (!hasValid) {
      setErrorMsg('Please enter at least one valid number.');
      setRows([]);
    } else {
      setErrorMsg(null);
      setRows(newRows);
    }
  };

  // --- Individual Row Adjustment ---
  const handleRowAdjustmentChange = (id: string, newValue: string) => {
    const parsedAdj = parseFloat(newValue) || 0;
    const hasMult = multiplier.trim() !== '' && !isNaN(parseFloat(multiplier));
    const baseMult = hasMult ? parseFloat(multiplier) : null;

    setRows(prev => prev.map(row => {
      if (row.id === id) {
        const final = row.original + parsedAdj;
        return {
          ...row,
          adjustment: newValue,
          final,
          price: baseMult !== null ? final * baseMult : null
        };
      }
      return row;
    }));
  };

  // --- Multiplier Update Propagation ---
  useEffect(() => {
    const hasMult = multiplier.trim() !== '' && !isNaN(parseFloat(multiplier));
    const baseMult = hasMult ? parseFloat(multiplier) : null;
    setRows(prev => prev.map(row => ({
      ...row,
      price: baseMult !== null ? row.final * baseMult : null
    })));
  }, [multiplier]);

  // --- Toast Notification ---
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // --- New Calculation ---
  const handleNewCalculation = () => {
    if (inputText.trim() || rows.length > 0) {
      setShowNewConfirmModal(true);
    } else {
      executeNewSession();
    }
  };

  const executeNewSession = () => {
    setInputText('');
    setDefaultAdjustment('-');
    setMultiplier('');
    setRows([]);
    setErrorMsg(null);
    setShowNewConfirmModal(false);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
    showToast('New calculation session started');
  };

  // --- Session History Storage Sync ---
  useEffect(() => {
    try {
      localStorage.setItem('proweightcalc_sessions', JSON.stringify(sessions));
    } catch (e) {
      console.error('Failed to save sessions to localStorage:', e);
    }
  }, [sessions]);

  // --- Session Management Functions ---
  const saveCurrentSession = (customTitle?: string) => {
    if (!inputText.trim()) {
      setErrorMsg('Cannot save empty calculation. Please enter weights first.');
      return;
    }

    const title = customTitle?.trim() || sessionTitle.trim() || `Preset ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const now = new Date();
    const formattedDate = now.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

    const lines = inputText.trim().split('\n').filter(l => !isNaN(parseFloat(l.trim())));
    const baseAdj = parseFloat(defaultAdjustment) || 0;
    const baseMult = parseFloat(multiplier) || 1;
    let totalWeight = 0;

    lines.forEach(l => {
      totalWeight += (parseFloat(l.trim()) + baseAdj);
    });

    const newSession: CalculationSession = {
      id: Math.random().toString(36).substring(2, 9),
      title,
      timestamp: formattedDate,
      inputText,
      defaultAdjustment,
      multiplier,
      itemCount: lines.length,
      totalFinalWeight: totalWeight,
      totalPrice: totalWeight * baseMult
    };

    setSessions(prev => [newSession, ...prev]);
    setShowSaveModal(false);
    setSessionTitle('');
    showToast(`Saved preset "${title}" successfully!`);
  };

  const restoreSession = (session: CalculationSession) => {
    setInputText(session.inputText);
    setDefaultAdjustment(session.defaultAdjustment);
    setMultiplier(session.multiplier);

    // Auto-calculate restored session
    setTimeout(() => {
      const lines = session.inputText.trim().split('\n');
      const newRows: CalculationRow[] = [];
      const baseAdj = parseFloat(session.defaultAdjustment) || 0;
      const hasMult = session.multiplier && session.multiplier.trim() !== '' && !isNaN(parseFloat(session.multiplier));
      const baseMult = hasMult ? parseFloat(session.multiplier) : null;

      lines.forEach((line, idx) => {
        const val = parseFloat(line.trim());
        if (isNaN(val)) return;
        const final = val + baseAdj;
        newRows.push({
          id: Math.random().toString(36).substring(2, 9),
          original: val,
          adjustment: session.defaultAdjustment || '0',
          final,
          price: baseMult !== null ? final * baseMult : null,
          index: idx + 1
        });
      });
      setRows(newRows);
      setErrorMsg(null);
    }, 50);

    setShowHistoryDrawer(false);
    showToast(`Restored "${session.title}"`);
  };

  const deleteSession = (id: string) => {
    setSessions(prev => prev.filter(s => s.id !== id));
    showToast('Session deleted');
  };

  const clearAllSessions = () => {
    if (window.confirm('Are you sure you want to clear all saved calculation history?')) {
      setSessions([]);
      showToast('All sessions cleared');
    }
  };

  // --- Totals Calculation ---
  const totals = useMemo(() => {
    return rows.reduce((acc, row) => ({
      original: acc.original + row.original,
      adjustment: acc.adjustment + (parseFloat(row.adjustment) || 0),
      final: acc.final + row.final,
      price: acc.price + (row.price ?? 0),
      hasPrice: acc.hasPrice || row.price !== null
    }), { original: 0, adjustment: 0, final: 0, price: 0, hasPrice: false });
  }, [rows]);

  // --- Export Logic ---
  const exportToCSV = () => {
    if (rows.length === 0) return;
    const headers = ['#', 'Weight', 'Crate Weight', 'Final Weight', 'Price'];
    const csvContent = [
      headers.join(','),
      ...rows.map(r => [r.index, r.original, r.adjustment || '0', r.final, r.price !== null ? r.price.toFixed(2) : '-'].join(',')),
      ['Total', totals.original.toFixed(2), totals.adjustment.toFixed(2), totals.final.toFixed(2), totals.hasPrice ? totals.price.toFixed(2) : '-'].join(',')
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `weights_${new Date().toISOString().slice(0, 10)}.csv`);
    link.click();
    setShowExportMenu(false);
  };

  const getCurrentRows = (): CalculationRow[] => {
    if (rows.length > 0) return rows;
    if (!inputText.trim()) return [];

    const lines = inputText.trim().split('\n');
    const newRows: CalculationRow[] = [];
    const baseAdj = parseFloat(defaultAdjustment) || 0;
    const hasMult = multiplier.trim() !== '' && !isNaN(parseFloat(multiplier));
    const baseMult = hasMult ? parseFloat(multiplier) : null;

    lines.forEach((line, idx) => {
      const val = parseFloat(line.trim());
      if (isNaN(val)) return;

      const final = val + baseAdj;
      const price = baseMult !== null ? final * baseMult : null;

      newRows.push({
        id: Math.random().toString(36).substring(2, 9),
        original: val,
        adjustment: defaultAdjustment || '0',
        final,
        price,
        index: idx + 1
      });
    });
    return newRows;
  };

  const buildStyledPDFDoc = (
    reportTitle: string,
    subtitleText: string,
    targetRows: CalculationRow[]
  ) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;

    // Totals calculations
    const origSum = targetRows.reduce((sum, r) => sum + r.original, 0);
    const adjSum = targetRows.reduce((sum, r) => sum + (parseFloat(r.adjustment) || 0), 0);
    const finalSum = targetRows.reduce((sum, r) => sum + r.final, 0);
    const priceSum = targetRows.reduce((sum, r) => sum + (r.price ?? 0), 0);
    const hasPrice = targetRows.some(r => r.price !== null);

    // --- Header Banner (Indigo / Slate Dark Theme) ---
    doc.setFillColor(15, 23, 42); // Slate-900 `#0F172A`
    doc.rect(0, 0, pageWidth, 38, 'F');

    // Accent line at top of banner
    doc.setFillColor(99, 102, 241); // Indigo-500 `#6366F1`
    doc.rect(0, 0, pageWidth, 3, 'F');

    // App Badge / Icon box
    doc.setFillColor(79, 70, 229); // Indigo-600 `#4F46E5`
    doc.roundedRect(14, 9, 22, 22, 3, 3, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('CW', 25, 23, { align: 'center' });

    // Document Title
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(reportTitle.toUpperCase(), 42, 19);

    // Subtitle / Date
    doc.setTextColor(148, 163, 184); // Slate-400 `#94A3B8`
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(subtitleText, 42, 27);

    // --- Summary Cards Section (KPI Boxes) ---
    const startY = 44;
    const cardGap = 4;
    const cardWidth = (pageWidth - 28 - (cardGap * 3)) / 4;
    const cardHeight = 22;

    const cardsData = [
      { label: 'ELEMENTS', val: `${targetRows.length}`, color: [79, 70, 229] },
      { label: 'TOTAL ORIGINAL', val: `${origSum.toFixed(2)}`, color: [51, 65, 85] },
      { label: 'TOTAL FINAL WEIGHT', val: `${finalSum.toFixed(2)}`, color: [67, 56, 202] },
      { label: 'TOTAL PRICE', val: hasPrice ? `${priceSum.toFixed(2)}` : '-', color: hasPrice ? [5, 150, 105] : [100, 116, 139] },
    ];

    cardsData.forEach((card, idx) => {
      const cardX = 14 + idx * (cardWidth + cardGap);
      
      // Card Box Background & Border
      doc.setFillColor(248, 250, 252); // Slate-50 `#F8FAFC`
      doc.setDrawColor(226, 232, 240); // Slate-200 `#E2E8F0`
      doc.setLineWidth(0.4);
      doc.roundedRect(cardX, startY, cardWidth, cardHeight, 2, 2, 'FD');

      // Card Label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139); // Slate-500 `#64748B`
      doc.text(card.label, cardX + 5, startY + 7);

      // Card Value
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(card.color[0], card.color[1], card.color[2]);
      doc.text(card.val, cardX + 5, startY + 16);
    });

    // --- Data Table ---
    const tableBody = targetRows.map(r => [
      r.index.toString().padStart(2, '0'),
      r.original.toFixed(2),
      (parseFloat(r.adjustment) || 0).toFixed(2),
      r.final.toFixed(2),
      r.price !== null ? r.price.toFixed(2) : '-'
    ]);

    const tableTotalRow = [
      'TOTAL',
      origSum.toFixed(2),
      adjSum.toFixed(2),
      finalSum.toFixed(2),
      hasPrice ? priceSum.toFixed(2) : '-'
    ];

    autoTable(doc, {
      head: [['#', 'ORIGINAL', 'CRATE WEIGHT', 'FINAL WEIGHT', 'PRICE']],
      body: [...tableBody, tableTotalRow],
      startY: startY + cardHeight + 6,
      theme: 'plain',
      styles: {
        font: 'courier',
        fontSize: 9.5,
        cellPadding: 4.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.3
      },
      headStyles: {
        font: 'helvetica',
        fontStyle: 'bold',
        fontSize: 8,
        fillColor: [79, 70, 229], // Indigo-600
        textColor: [255, 255, 255],
        halign: 'center',
        cellPadding: 5.5
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 16, fontStyle: 'bold', textColor: [100, 116, 139] },
        1: { halign: 'right', fontStyle: 'bold', textColor: [51, 65, 85] },
        2: { halign: 'right', textColor: [71, 85, 105] },
        3: { halign: 'right', fontStyle: 'bold', textColor: [67, 56, 202] },
        4: { halign: 'right', fontStyle: 'bold', textColor: [5, 150, 105] }
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      didParseCell: (data) => {
        // Highlight total row at bottom
        if (data.row.index === tableBody.length) {
          data.cell.styles.fillColor = [238, 242, 255]; // Indigo-50 `#EEF2FF`
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fontSize = 10;
          if (data.column.index === 0) {
            data.cell.styles.textColor = [67, 56, 202];
            data.cell.styles.font = 'helvetica';
          } else if (data.column.index === 3) {
            data.cell.styles.textColor = [67, 56, 202];
          } else if (data.column.index === 4) {
            data.cell.styles.textColor = [5, 150, 105];
          }
        }
      },
      didDrawPage: (data) => {
        // Footer on every page
        const str = `Page ${data.pageNumber} of ${doc.getNumberOfPages()}`;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(str, pageWidth - 14, pageHeight - 10, { align: 'right' });
        doc.text('Crate Weight Calc — Precision Analytics Module v2.0', 14, pageHeight - 10);
      }
    });

    return doc;
  };

  const generatePDFDoc = (targetRows: CalculationRow[]) => {
    const dateStr = new Date().toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    return buildStyledPDFDoc('Crate Weight Calculation Report', `Generated on: ${dateStr}`, targetRows);
  };

  const exportToPDF = () => {
    const targetRows = getCurrentRows();
    if (targetRows.length === 0) {
      setErrorMsg('Please enter weight values first.');
      return;
    }
    const doc = generatePDFDoc(targetRows);
    doc.save(`weights_${new Date().toISOString().slice(0, 10)}.pdf`);
    setShowExportMenu(false);
  };

  // --- Share Handler (Shares as PDF) ---
  const handleShare = async () => {
    const targetRows = getCurrentRows();
    if (targetRows.length === 0) {
      setErrorMsg('Nothing to share. Please enter weight values first.');
      return;
    }

    const doc = generatePDFDoc(targetRows);
    const pdfBlob = doc.output('blob');
    const filename = `weights_${new Date().toISOString().slice(0, 10)}.pdf`;
    const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });

    if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
      try {
        await navigator.share({
          files: [pdfFile],
          title: 'Crate Weight Calculation Report',
          text: 'Here is the Crate Weight Calculation Report PDF.'
        });
        showToast('PDF shared successfully!');
        return;
      } catch (err: any) {
        if (err.name === 'AbortError') return;
      }
    }

    // Fallback if Web Share API with files is not supported
    doc.save(filename);
    showToast('PDF downloaded for sharing!');
  };

  // --- Individual Session Export Helpers ---
  const exportSessionToCSV = (session: CalculationSession) => {
    const lines = session.inputText.trim().split('\n');
    const baseAdj = parseFloat(session.defaultAdjustment) || 0;
    const hasMult = session.multiplier && session.multiplier.trim() !== '' && !isNaN(parseFloat(session.multiplier));
    const baseMult = hasMult ? parseFloat(session.multiplier) : null;
    const headers = ['#', 'Weight', 'Crate Weight', 'Final Weight', 'Price'];

    let origSum = 0;
    let adjSum = 0;
    let finalSum = 0;
    let priceSum = 0;

    const csvRows: string[][] = [];
    lines.forEach((line, idx) => {
      const val = parseFloat(line.trim());
      if (isNaN(val)) return;
      const final = val + baseAdj;
      const price = baseMult !== null ? final * baseMult : null;
      origSum += val;
      adjSum += baseAdj;
      finalSum += final;
      if (price !== null) priceSum += price;
      csvRows.push([(idx + 1).toString(), val.toString(), baseAdj.toString(), final.toString(), price !== null ? price.toString() : '-']);
    });

    const csvContent = [
      headers.join(','),
      ...csvRows.map(r => r.join(',')),
      ['Total', origSum.toFixed(2), adjSum.toFixed(2), finalSum.toFixed(2), hasMult ? priceSum.toFixed(2) : '-'].join(',')
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${session.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${new Date().toISOString().slice(0, 10)}.csv`);
    link.click();
    showToast(`Exported "${session.title}" to CSV`);
  };

  const exportSessionToPDF = (session: CalculationSession) => {
    const lines = session.inputText.trim().split('\n');
    const baseAdj = parseFloat(session.defaultAdjustment) || 0;
    const hasMult = session.multiplier && session.multiplier.trim() !== '' && !isNaN(parseFloat(session.multiplier));
    const baseMult = hasMult ? parseFloat(session.multiplier) : null;

    const sessionRows: CalculationRow[] = [];
    lines.forEach((line, idx) => {
      const val = parseFloat(line.trim());
      if (isNaN(val)) return;
      const final = val + baseAdj;
      const price = baseMult !== null ? final * baseMult : null;
      sessionRows.push({
        id: Math.random().toString(36).substring(2, 9),
        original: val,
        adjustment: session.defaultAdjustment || '0',
        final,
        price,
        index: idx + 1
      });
    });

    const doc = buildStyledPDFDoc(
      `PRESET REPORT: ${session.title}`,
      `Saved on: ${session.timestamp}`,
      sessionRows
    );

    doc.save(`${session.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast(`Exported "${session.title}" to PDF`);
  };

  // --- Line Number Rendering ---
  const lineNumbers = useMemo(() => {
    const lines = inputText === '' ? [''] : inputText.split('\n');
    return lines.map((_, i) => i + 1);
  }, [inputText]);

  return (
    <div className="min-h-screen p-4 sm:p-6 md:p-8 pt-4 sm:pt-6 font-sans">
      <div className="max-w-4xl mx-auto space-y-3 sm:space-y-4">

        {/* Header Navigation Bar */}
        <header className="flex items-center justify-between py-2 px-1 gap-2 border-b border-white/5 pb-3">
          {/* Left Action: NEW Button */}
          <div className="flex items-center shrink-0">
            <button
              onClick={handleNewCalculation}
              title="Start New Calculation"
              className="p-2 px-3 sm:px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center gap-1.5 active:scale-95 border border-emerald-400/30 hover:scale-105"
            >
              <Plus className="w-4 h-4 text-white shrink-0" />
              <span>NEW</span>
            </button>
          </div>

          {/* Center Brand Title */}
          <div className="flex flex-col items-center justify-center text-center px-1">
            <div className="flex items-center justify-center">
              <div className="w-8 h-8 sm:w-10 sm:h-10 bg-indigo-600 rounded-xl flex items-center justify-center accent-glow mr-2 shrink-0 shadow-md">
                <Calculator className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </div>
              <h1 className="text-base sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                Crate Weight <span className="text-indigo-600 dark:text-indigo-400 font-normal">Calc</span>
              </h1>
            </div>
            <p className="text-slate-500 dark:text-slate-400 text-[8px] sm:text-[10px] font-medium uppercase tracking-[0.2em] mt-0.5 hidden sm:block">
              Precision Analytics Module v2.0
            </p>
          </div>

          {/* Right Actions: Install PWA & Menu */}
          <div className="flex items-center gap-2 shrink-0">
            {isInstallable && (
              <button
                onClick={handleInstallPWA}
                title="Install App as PWA"
                className="p-2 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] sm:text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center gap-1 active:scale-95 border border-indigo-400/30 accent-glow"
              >
                <Smartphone className="w-4 h-4 text-white" />
                <span className="hidden md:inline">Install App</span>
              </button>
            )}
            <button
              onClick={() => setShowMenuDrawer(true)}
              title="Open Menu"
              className="relative p-2 sm:p-2.5 rounded-xl bg-card dark:glass border border-border hover:bg-muted/50 transition-all cursor-pointer hover:scale-105 active:scale-95 shadow-sm flex items-center justify-center"
            >
              <Menu className="w-5 h-5 sm:w-6 sm:h-6 text-indigo-400" />
              {sessions.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-indigo-600 text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center border border-white/20">
                  {sessions.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Input Area */}
        <section className="bg-card dark:glass border border-border shadow-md rounded-xl overflow-hidden transition-all">
          <div className="flex items-center justify-between px-3 py-2 sm:px-4 sm:py-2.5 border-b border-border bg-muted/10">
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Source Weights <span className="font-normal normal-case opacity-60">(New line separated)</span></span>
            <div className="flex items-center space-x-2 sm:space-x-3">
              <span className="bg-indigo-600 text-white px-2 py-0.5 rounded border border-white/10 text-[9px] font-bold tracking-widest font-mono accent-glow uppercase">
                {inputText.split('\n').filter(l => l.trim() !== '').length} Elements
              </span>
              <button
                onClick={() => setInputText('')}
                className="p-1 px-2.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-red-500 hover:bg-red-500/10 rounded transition-colors border border-red-500/20 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="flex h-60 sm:h-64 bg-background border-t border-border">
            <div
              ref={lineNumbersRef}
              className="w-10 sm:w-12 bg-black/10 dark:bg-black/20 border-r border-border flex flex-col items-center py-3 text-muted-foreground font-mono text-[11px] overflow-hidden select-none opacity-40"
            >
              {lineNumbers.map(n => (
                <div key={n} className="h-6 leading-6">{n}</div>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              onScroll={handleScroll}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="// Enter values here..."
              spellCheck={false}
              className="flex-1 p-3 bg-transparent outline-none resize-none font-mono text-[13px] leading-6"
            />
          </div>
        </section>

        {/* Configuration Controls (Side by side) */}
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <section className="bg-card dark:glass border border-border shadow-sm rounded-xl p-2.5 sm:p-3.5 transition-all">
            <label className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-muted-foreground block mb-1 sm:mb-1.5">CRATE WEIGHT</label>
            <input
              type="text"
              value={defaultAdjustment}
              placeholder="-0.00"
              onChange={(e) => {
                let val = e.target.value;
                if (val === '' || val === '-') {
                  setDefaultAdjustment(val);
                  return;
                }
                // Auto-prefix minus sign if user enters a positive number
                if (/^\d*\.?\d*$/.test(val) && val !== '') {
                  val = '-' + val;
                }
                if (/^-?\d*\.?\d*$/.test(val)) {
                  setDefaultAdjustment(val);
                }
              }}
              className="w-full bg-background border border-border rounded-lg px-2.5 py-1.5 sm:px-3 sm:py-1.5 font-mono text-xs sm:text-sm outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all placeholder:opacity-30"
            />
          </section>

          <section className="bg-card dark:glass border border-border shadow-sm rounded-xl p-2.5 sm:p-3.5 transition-all">
            <label className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-muted-foreground block mb-1 sm:mb-1.5">PRICE</label>
            <input
              type="text"
              value={multiplier}
              placeholder="1"
              onChange={(e) => {
                const val = e.target.value;
                if (val === '' || val === '-' || /^-?\d*\.?\d*$/.test(val)) {
                  setMultiplier(val);
                }
              }}
              className="w-full bg-background border border-border rounded-lg px-2.5 py-1.5 sm:px-3 sm:py-1.5 font-mono text-xs sm:text-sm outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all placeholder:opacity-30"
            />
          </section>
        </div>

        {/* Main Actions (Run Adjustments, Save, Export) */}
        <div className="grid grid-cols-12 gap-2 sm:gap-3">
          <button
            onClick={applyCalculations}
            className="col-span-6 w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 px-2 sm:py-3 sm:px-4 rounded-xl shadow-lg accent-glow transition-all flex items-center justify-center space-x-1.5 active:scale-[0.98] group cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:scale-110 transition-transform shrink-0" />
            <span className="uppercase tracking-widest text-[9px] sm:text-xs whitespace-nowrap">Run Adjustments</span>
          </button>

          <button
            onClick={() => {
              if (!inputText.trim()) {
                setErrorMsg('Please enter weight values first.');
                return;
              }
              setShowSaveModal(true);
            }}
            className="col-span-3 w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-1 sm:py-3 sm:px-3 rounded-xl shadow-md transition-all flex items-center justify-center space-x-1 sm:space-x-1.5 active:scale-[0.98] group cursor-pointer"
            title="Save current calculation as a preset"
          >
            <Save className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
            <span className="uppercase tracking-widest text-[9px] sm:text-xs whitespace-nowrap">Save</span>
          </button>

          <button
            onClick={handleShare}
            className="col-span-3 w-full bg-card dark:glass border border-border hover:bg-white/5 font-bold py-2.5 px-1 sm:py-3 sm:px-3 rounded-xl shadow-sm transition-all flex items-center justify-center space-x-1 sm:space-x-1.5 active:scale-[0.98] cursor-pointer"
            title="Share calculation summary"
          >
            <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-400 shrink-0" />
            <span className="uppercase tracking-widest text-[9px] sm:text-xs whitespace-nowrap">Share</span>
          </button>
        </div>

        {/* Error Message */}
        <AnimatePresence>
          {errorMsg && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="bg-indigo-500/5 border border-indigo-500/20 rounded-xl p-2.5 text-indigo-400 text-[10px] sm:text-xs font-bold tracking-wider uppercase flex items-center justify-center"
            >
              <span className="mr-2 text-base">!</span> {errorMsg}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Data Table */}
        <AnimatePresence>
          {rows.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white dark:bg-[#0D0E12] border border-slate-200 dark:border-indigo-500/30 shadow-lg rounded-xl overflow-hidden transition-all"
            >
              <div className="w-full">
                <table className="w-full text-xs text-left border-collapse table-fixed">
                  <thead className="bg-slate-100 dark:bg-black/40 border-b border-slate-200 dark:border-white/10">
                    <tr>
                      <th className="w-[10%] px-1 sm:px-3 py-2.5 font-bold text-[10px] uppercase tracking-wider text-slate-700 dark:text-slate-300 text-center">#</th>
                      <th className="w-[22%] px-1 sm:px-3 py-2.5 font-bold text-[10px] uppercase tracking-wider text-slate-700 dark:text-slate-300 text-center">Original</th>
                      <th className="w-[24%] px-1 sm:px-3 py-2.5 font-bold text-[10px] uppercase tracking-wider text-slate-700 dark:text-slate-300 text-center">Crate Weight</th>
                      <th className="w-[22%] px-1 sm:px-3 py-2.5 font-bold text-[10px] uppercase tracking-wider text-indigo-600 dark:text-indigo-400 text-center">Final Weight</th>
                      <th className="w-[22%] px-1 sm:px-3 py-2.5 font-bold text-[10px] uppercase tracking-wider text-slate-700 dark:text-slate-300 text-center">Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                    {rows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors group">
                        <td className="px-1 sm:px-3 py-2 text-center font-mono text-[10px] text-slate-400 dark:text-slate-500 font-semibold">{row.index.toString().padStart(2, '0')}</td>
                        <td className="px-1 sm:px-3 py-2 text-center font-mono font-medium text-xs text-slate-800 dark:text-slate-200">{row.original.toFixed(2)}</td>
                        <td className="px-1 sm:px-3 py-2 text-center">
                          <input
                            type="text"
                            value={row.adjustment}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '' || val === '-' || /^-?\d*\.?\d*$/.test(val)) {
                                handleRowAdjustmentChange(row.id, val);
                              }
                            }}
                            className="w-full max-w-14 sm:max-w-20 bg-slate-100 dark:bg-black/30 border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white rounded px-1 py-0.5 sm:px-2 font-mono text-[10px] sm:text-[11px] text-center outline-none focus:border-indigo-500 transition-colors shadow-inner"
                          />
                        </td>
                        <td className="px-1 sm:px-3 py-2 text-center font-mono font-bold text-xs text-indigo-600 dark:text-indigo-400">{row.final.toFixed(2)}</td>
                        <td className="px-1 sm:px-3 py-2 text-center font-mono font-bold text-xs tracking-tighter text-emerald-600 dark:text-emerald-400">
                          {row.price !== null ? row.price.toFixed(2) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-indigo-50 dark:bg-indigo-950/40 border-t-2 border-indigo-500/30">
                    <tr className="font-bold">
                      <td className="px-1 sm:px-3 py-2.5 text-center uppercase text-[10px] tracking-wider text-indigo-700 dark:text-indigo-300 font-bold">Total</td>
                      <td className="px-1 sm:px-3 py-2.5 text-center font-mono text-xs font-bold text-slate-800 dark:text-indigo-100">{totals.original.toFixed(2)}</td>
                      <td className="px-1 sm:px-3 py-2.5 text-center font-mono text-xs font-bold text-slate-800 dark:text-indigo-100">{totals.adjustment.toFixed(2)}</td>
                      <td className="px-1 sm:px-3 py-2.5 text-center font-mono text-xs font-bold text-indigo-700 dark:text-indigo-200 underline decoration-indigo-500/50 underline-offset-4">{totals.final.toFixed(2)}</td>
                      <td className="px-1 sm:px-3 py-2.5 text-center font-mono text-xs sm:text-sm md:text-base font-bold text-emerald-700 dark:text-emerald-400 tracking-tighter accent-glow">
                        {totals.hasPrice ? totals.price.toFixed(2) : '-'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        <footer className="h-8 sm:h-9 bg-slate-100 dark:bg-black/20 border border-slate-200 dark:border-white/5 rounded-xl flex items-center px-3 sm:px-4 shrink-0 justify-between text-[9px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider font-mono">
          <div className="flex gap-2 sm:gap-4">
            <span>Core: LogicPort</span>
            <span>OS: AIS_VITE</span>
          </div>
          <div className="flex gap-2 sm:gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full accent-glow animate-pulse"></span>
              Precision Sync
            </span>
          </div>
        </footer>

        {/* Toast Notification */}
        <AnimatePresence>
          {toastMsg && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="fixed bottom-6 right-6 z-50 bg-indigo-600 text-white px-4 py-3 rounded-xl shadow-2xl border border-white/20 text-xs font-bold uppercase tracking-wider flex items-center gap-2"
            >
              <Check className="w-4 h-4 text-emerald-300" />
              <span>{toastMsg}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Save Preset Modal */}
        <AnimatePresence>
          {showSaveModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                onClick={() => setShowSaveModal(false)}
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm cursor-pointer"
              />
              <motion.div
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="relative z-50 bg-white dark:bg-[#0D0E12] text-slate-900 dark:text-white border border-slate-200 dark:border-indigo-500/30 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4 cursor-default"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-sm uppercase tracking-wider">
                    <Save className="w-4 h-4" />
                    <span>Save Calculation Preset</span>
                  </div>
                  <button
                    onClick={() => setShowSaveModal(false)}
                    className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 block">Preset Title</label>
                  <input
                    type="text"
                    placeholder="e.g. Batch #104 - Shift A"
                    value={sessionTitle}
                    onChange={(e) => setSessionTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveCurrentSession();
                    }}
                    autoFocus
                    className="w-full bg-slate-100 dark:bg-[#161822] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 dark:focus:border-indigo-500 rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-indigo-500/30 transition-all shadow-inner"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setShowSaveModal(false)}
                    className="flex-1 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => saveCurrentSession()}
                    className="flex-1 py-2.5 text-xs font-bold uppercase tracking-wider text-white bg-indigo-600 rounded-xl hover:bg-indigo-500 shadow-md cursor-pointer"
                  >
                    Save Preset
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* New Session Confirmation Modal */}
        <AnimatePresence>
          {showNewConfirmModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                onClick={() => setShowNewConfirmModal(false)}
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm cursor-pointer"
              />
              <motion.div
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="relative z-50 bg-white dark:bg-[#0D0E12] text-slate-900 dark:text-white border border-slate-200 dark:border-emerald-500/30 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4 cursor-default"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm uppercase tracking-wider">
                    <Plus className="w-4 h-4" />
                    <span>Start New Session?</span>
                  </div>
                  <button
                    onClick={() => setShowNewConfirmModal(false)}
                    className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  The <strong className="text-slate-900 dark:text-white font-semibold">SOURCE WEIGHTS</strong> block contains input data. Starting a new session will clear your current weight entries and reset adjustments.
                </p>

                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <button
                    onClick={() => setShowNewConfirmModal(false)}
                    className="py-2.5 px-3 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      setShowNewConfirmModal(false);
                      setShowSaveModal(true);
                    }}
                    className="flex-1 py-2.5 px-3 text-xs font-bold uppercase tracking-wider text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-md cursor-pointer flex items-center justify-center gap-1.5"
                    title="Save current calculation as a preset first"
                  >
                    <Save className="w-4 h-4 text-white" />
                    <span>Save First</span>
                  </button>
                  <button
                    onClick={executeNewSession}
                    className="flex-1 py-2.5 px-3 text-xs font-bold uppercase tracking-wider text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4 text-white" />
                    <span>Discard & Start New</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* History & Presets Slide-over Drawer */}
        <AnimatePresence>
          {showHistoryDrawer && (
            <div className="fixed inset-0 z-50 flex justify-end">
              <div
                onClick={() => setShowHistoryDrawer(false)}
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm cursor-pointer"
              />
              <motion.div
                onClick={(e) => e.stopPropagation()}
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="relative z-50 bg-white dark:bg-[#0D0E12] text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-800 w-full max-w-md h-full flex flex-col shadow-2xl p-6 space-y-6 overflow-hidden cursor-default"
              >
                {/* Header */}
                <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-white/10">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-indigo-600/10 dark:bg-indigo-600/20 border border-indigo-500/30">
                      <History className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-wider">Presets & History</h2>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">{sessions.length} Saved Sessions</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <button
                        onClick={() => setShowHistoryExportMenu(!showHistoryExportMenu)}
                        className="p-1.5 px-2.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 hover:border-indigo-500 text-slate-700 dark:text-slate-300 font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-sm"
                        title="Export Current Calculation"
                      >
                        <Download className="w-3.5 h-3.5 text-indigo-400" />
                        <span className="text-[10px]">Export</span>
                        <ChevronDown className={cn("w-3 h-3 transition-transform", showHistoryExportMenu && "rotate-180")} />
                      </button>
                      <AnimatePresence>
                        {showHistoryExportMenu && (
                          <motion.div
                            initial={{ opacity: 0, y: 5, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 5, scale: 0.95 }}
                            className="absolute right-0 top-full mt-1.5 w-44 bg-[#0D0E12] border border-indigo-500/30 rounded-xl shadow-2xl p-1.5 z-50 backdrop-blur-xl"
                          >
                            <button
                              onClick={() => {
                                exportToCSV();
                                setShowHistoryExportMenu(false);
                              }}
                              className="w-full flex items-center space-x-2 p-2 rounded-lg hover:bg-white/10 text-left transition-colors text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                              <span>CSV Format</span>
                            </button>
                            <button
                              onClick={() => {
                                exportToPDF();
                                setShowHistoryExportMenu(false);
                              }}
                              className="w-full flex items-center space-x-2 p-2 rounded-lg hover:bg-white/10 text-left transition-colors text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5 text-indigo-400" />
                              <span>PDF Format</span>
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    <button
                      onClick={() => setShowHistoryDrawer(false)}
                      className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Session List */}
                <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                  {sessions.length === 0 ? (
                    <div className="text-center py-16 space-y-3 opacity-60">
                      <Clock className="w-10 h-10 mx-auto text-indigo-500/50 dark:text-indigo-400/50" />
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">No Saved Sessions Yet</p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-xs mx-auto">Click the "Save" button on any calculation run to store presets locally on your device.</p>
                    </div>
                  ) : (
                    sessions.map((session) => (
                      <div
                        key={session.id}
                        className="bg-slate-100 dark:bg-[#161822] border border-slate-300 dark:border-slate-800 hover:border-indigo-500/40 rounded-xl p-4 transition-all space-y-3 group"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">{session.title}</h3>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1 mt-0.5">
                              <Clock className="w-3 h-3" />
                              <span>{session.timestamp}</span>
                            </p>
                          </div>
                          <button
                            onClick={() => deleteSession(session.id)}
                            className="text-red-500 hover:text-red-600 p-1 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
                            title="Delete Session"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 bg-slate-200 dark:bg-[#0A0B0E] rounded-lg p-2.5 text-center font-mono text-[11px]">
                          <div>
                            <span className="block text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Items</span>
                            <span className="font-bold text-slate-800 dark:text-slate-300">{session.itemCount}</span>
                          </div>
                          <div>
                            <span className="block text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Weight</span>
                            <span className="font-bold text-indigo-600 dark:text-indigo-300">{session.totalFinalWeight.toFixed(2)}</span>
                          </div>
                          <div>
                            <span className="block text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Price</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">{session.totalPrice.toFixed(2)}</span>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={() => restoreSession(session)}
                            className="flex-1 bg-indigo-600/10 dark:bg-indigo-600/20 hover:bg-indigo-600 text-indigo-600 dark:text-indigo-300 hover:text-white border border-indigo-500/30 font-bold py-2 px-3 rounded-lg text-xs uppercase tracking-wider transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>

                          <div className="relative">
                            <button
                              onClick={() => setOpenSessionExportId(openSessionExportId === session.id ? null : session.id)}
                              className="bg-slate-200 dark:bg-[#0A0B0E] border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-slate-700 dark:text-slate-300 font-bold py-2 px-3 rounded-lg text-xs uppercase tracking-wider transition-all flex items-center justify-center space-x-1 cursor-pointer"
                              title="Export Saved Session"
                            >
                              <Download className="w-3.5 h-3.5 text-indigo-400" />
                              <span>Export</span>
                            </button>
                            <AnimatePresence>
                              {openSessionExportId === session.id && (
                                <motion.div
                                  initial={{ opacity: 0, y: 5, scale: 0.95 }}
                                  animate={{ opacity: 1, y: 0, scale: 1 }}
                                  exit={{ opacity: 0, y: 5, scale: 0.95 }}
                                  className="absolute right-0 bottom-full mb-1.5 w-40 bg-[#0D0E12] border border-indigo-500/30 rounded-xl shadow-2xl p-1.5 z-50 overflow-hidden backdrop-blur-xl"
                                >
                                  <button
                                    onClick={() => {
                                      exportSessionToCSV(session);
                                      setOpenSessionExportId(null);
                                    }}
                                    className="w-full flex items-center space-x-2 p-2 rounded-lg hover:bg-white/10 text-left transition-colors text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                  >
                                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>CSV File</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      exportSessionToPDF(session);
                                      setOpenSessionExportId(null);
                                    }}
                                    className="w-full flex items-center space-x-2 p-2 rounded-lg hover:bg-white/10 text-left transition-colors text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                  >
                                    <Printer className="w-3.5 h-3.5 text-indigo-400" />
                                    <span>PDF File</span>
                                  </button>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Footer Controls */}
                {sessions.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-white/10">
                    <button
                      onClick={clearAllSessions}
                      className="w-full text-center text-red-500 hover:text-red-600 text-xs font-bold uppercase tracking-wider py-2 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear All History</span>
                    </button>
                  </div>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Navigation & Settings Menu Drawer */}
        <AnimatePresence>
          {showMenuDrawer && (
            <div className="fixed inset-0 z-50 flex justify-end">
              <div
                onClick={() => setShowMenuDrawer(false)}
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm cursor-pointer"
              />
              <motion.div
                onClick={(e) => e.stopPropagation()}
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="relative z-50 bg-white dark:bg-[#0D0E12] text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-800 w-full max-w-xs sm:max-w-sm h-full flex flex-col shadow-2xl p-6 space-y-6 overflow-hidden cursor-default"
              >
                {/* Header */}
                <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-indigo-600 dark:bg-indigo-600 text-white shadow-sm">
                      <Menu className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-wider">App Menu</h2>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">Options & Settings</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowMenuDrawer(false)}
                    className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Options List */}
                <div className="flex-1 space-y-3">
                  {/* New Calculation Option */}
                  <button
                    onClick={() => {
                      setShowMenuDrawer(false);
                      handleNewCalculation();
                    }}
                    className="w-full bg-slate-100 dark:bg-[#161822] border border-slate-300 dark:border-slate-800 hover:border-emerald-500 rounded-xl p-4 transition-all flex items-center justify-between group cursor-pointer"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="p-2.5 rounded-lg bg-emerald-600 text-white shadow-sm">
                        <Plus className="w-5 h-5 text-white" />
                      </div>
                      <div className="text-left">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">New Calculation</div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">Clear data & start fresh</div>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-white bg-emerald-600 uppercase tracking-wider px-2.5 py-1 rounded-md shadow-sm group-hover:bg-emerald-500 transition-colors">
                      Start
                    </span>
                  </button>

                  {/* Presets & History Block */}
                  <div className="bg-slate-100 dark:bg-[#161822] border border-slate-300 dark:border-slate-800 rounded-xl p-4 transition-all space-y-3">
                    <div className="flex items-center justify-between">
                      <button
                        onClick={() => {
                          setShowMenuDrawer(false);
                          setShowHistoryDrawer(true);
                        }}
                        className="flex items-center space-x-3 text-left hover:opacity-80 cursor-pointer flex-1"
                      >
                        <div className="p-2.5 rounded-lg bg-indigo-600 text-white shadow-sm">
                          <History className="w-5 h-5 text-white" />
                        </div>
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Presets & History</div>
                          <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{sessions.length} Saved Sessions</div>
                        </div>
                      </button>
                      {sessions.length > 0 && (
                        <span className="bg-indigo-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full font-mono ml-2">
                          {sessions.length}
                        </span>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-white/5 flex gap-2">
                      <button
                        onClick={() => {
                          setShowMenuDrawer(false);
                          setShowHistoryDrawer(true);
                        }}
                        className="flex-1 bg-indigo-600/10 dark:bg-indigo-600/20 hover:bg-indigo-600 text-indigo-600 dark:text-indigo-300 hover:text-white border border-indigo-500/30 font-bold py-2 px-2 rounded-lg text-[10px] uppercase tracking-wider transition-all flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Open History</span>
                      </button>

                      <div className="relative flex-1">
                        <button
                          onClick={() => setShowMenuExportMenu(!showMenuExportMenu)}
                          className="w-full bg-slate-200 dark:bg-[#0A0B0E] border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-slate-700 dark:text-slate-300 font-bold py-2 px-2 rounded-lg text-[10px] uppercase tracking-wider transition-all flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-indigo-400" />
                          <span>Export</span>
                          <ChevronDown className={cn("w-3 h-3 transition-transform", showMenuExportMenu && "rotate-180")} />
                        </button>
                        <AnimatePresence>
                          {showMenuExportMenu && (
                            <motion.div
                              initial={{ opacity: 0, y: 5, scale: 0.95 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 5, scale: 0.95 }}
                              className="absolute right-0 top-full mt-1.5 w-40 bg-[#0D0E12] border border-indigo-500/30 rounded-xl shadow-2xl p-1.5 z-50 backdrop-blur-xl"
                            >
                              <button
                                onClick={() => {
                                  exportToCSV();
                                  setShowMenuExportMenu(false);
                                }}
                                className="w-full flex items-center space-x-2 p-2 rounded-lg hover:bg-white/10 text-left transition-colors text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                                <span>CSV Format</span>
                              </button>
                              <button
                                onClick={() => {
                                  exportToPDF();
                                  setShowMenuExportMenu(false);
                                }}
                                className="w-full flex items-center space-x-2 p-2 rounded-lg hover:bg-white/10 text-left transition-colors text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5 text-indigo-400" />
                                <span>PDF Format</span>
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>

                  {/* Display Theme */}
                  <button
                    onClick={() => setIsDarkMode(!isDarkMode)}
                    className="w-full bg-slate-100 dark:bg-[#161822] border border-slate-300 dark:border-slate-800 hover:border-indigo-500 rounded-xl p-4 transition-all flex items-center justify-between group cursor-pointer"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="p-2.5 rounded-lg bg-indigo-600 text-white shadow-sm">
                        {isDarkMode ? <Sun className="w-5 h-5 text-white" /> : <Moon className="w-5 h-5 text-white" />}
                      </div>
                      <div className="text-left">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Display Theme</div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{isDarkMode ? 'Dark Portal Mode' : 'Light Classic Mode'}</div>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-white bg-indigo-600 uppercase tracking-wider px-2.5 py-1 rounded-md shadow-sm">
                      {isDarkMode ? 'Dark' : 'Light'}
                    </span>
                  </button>
                </div>

                {/* Footer Metadata */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-center space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500 dark:text-slate-400">Crate Weight Calc v2.0</div>
                  <div className="text-[9px] font-mono text-slate-400 dark:text-slate-500">Local-First PWA • Precision Module</div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
}
