import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Transaction, Category } from '../types';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  LineChart, Line, Cell, PieChart, Pie, Legend, AreaChart, Area
} from 'recharts';
import { formatCurrency, t } from '../utils/i18n';
import { 
  FileText, 
  Download, 
  Calendar, 
  Filter, 
  ChevronDown, 
  FileSpreadsheet, 
  Search, 
  CheckCircle2, 
  RotateCcw,
  ArrowRight,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { subscribeToTransactions, subscribeToCategories } from '../services/firestoreService';

export default function Reports({ focusedReport }: { focusedReport?: 'monthly' | 'annual' }) {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportType, setReportType] = useState<'daily' | 'weekly' | 'monthly'>(focusedReport === 'monthly' ? 'monthly' : 'monthly');
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'INCOME' | 'EXPENSE'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const lang = user?.language || 'en';
  const currency = user?.currency || 'USD';

  useEffect(() => {
    if (!user?.id) return;

    const unsubTx = subscribeToTransactions(user.id.toString(), (data) => {
      setTransactions(data);
      setLoading(false);
    });

    const unsubCat = subscribeToCategories(user.id.toString(), (catData) => {
      setCategories(catData);
    });

    return () => {
      unsubTx();
      unsubCat();
    };
  }, [user?.id]);

  const activeTransactions = transactions.filter(t => t.status === 'ACTIVE' || !t.status);

  // Data Processing for different report types
  const getDailyData = () => {
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const data = [];
    for (let i = 1; i <= daysInMonth; i++) {
      const dateStr = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      const dayTransactions = activeTransactions.filter(t => t.date === dateStr);
      data.push({
        name: i.toString(),
        income: dayTransactions.filter(t => t.type === 'INCOME').reduce((acc, t) => acc + t.amount, 0),
        expense: dayTransactions.filter(t => t.type === 'EXPENSE').reduce((acc, t) => acc + t.amount, 0),
      });
    }
    return data;
  };

  const getWeeklyData = () => {
    // Group by week of the year
    const data: { [key: string]: { income: number, expense: number, label: string, weekNum: number } } = {};
    
    activeTransactions.forEach(t => {
      const d = new Date(t.date);
      if (d.getFullYear() !== selectedYear) return;
      
      // Simple week calculation
      const oneJan = new Date(d.getFullYear(), 0, 1);
      const numberOfDays = Math.floor((d.getTime() - oneJan.getTime()) / (24 * 60 * 60 * 1000));
      const weekNum = Math.ceil((d.getDay() + 1 + numberOfDays) / 7);
      
      const key = `Week ${weekNum}`;
      if (!data[key]) {
        // Calculate start and end of week
        const startOfWeek = new Date(selectedYear, 0, 1 + (weekNum - 1) * 7);
        const endOfWeek = new Date(selectedYear, 0, 1 + (weekNum - 1) * 7 + 6);
        const dateRange = `${startOfWeek.toLocaleString('default', { month: 'short', day: 'numeric' })} - ${endOfWeek.toLocaleString('default', { month: 'short', day: 'numeric' })}`;
        
        data[key] = { income: 0, expense: 0, label: dateRange, weekNum };
      }
      
      if (t.type === 'INCOME') data[key].income += t.amount;
      else data[key].expense += t.amount;
    });

    return Object.values(data).sort((a, b) => a.weekNum - b.weekNum);
  };

  const getMonthlyData = () => {
    const data = [];
    for (let i = 0; i < 12; i++) {
      const monthTransactions = activeTransactions.filter(t => {
        const d = new Date(t.date);
        return d.getMonth() === i && d.getFullYear() === selectedYear;
      });
      data.push({
        name: new Date(selectedYear, i).toLocaleString('default', { month: 'short' }),
        income: monthTransactions.filter(t => t.type === 'INCOME').reduce((acc, t) => acc + t.amount, 0),
        expense: monthTransactions.filter(t => t.type === 'EXPENSE').reduce((acc, t) => acc + t.amount, 0),
      });
    }
    return data;
  };

  const chartData = reportType === 'daily' ? getDailyData() : reportType === 'weekly' ? getWeeklyData() : getMonthlyData();

  // Category breakdown for the selected period
  const getCategoryData = () => {
    const filtered = activeTransactions.filter(t => {
      const d = new Date(t.date);
      if (reportType === 'daily') {
        return d.getMonth() === selectedMonth && d.getFullYear() === selectedYear;
      }
      return d.getFullYear() === selectedYear;
    });

    return filtered
      .filter(t => t.type === 'EXPENSE')
      .reduce((acc: any[], t) => {
        const catName = t.categoryName || 'Unknown';
        const existing = acc.find(item => item.name === catName);
        if (existing) {
          existing.value += t.amount;
        } else {
          acc.push({ name: catName, value: t.amount });
        }
        return acc;
      }, [])
      .sort((a, b) => b.value - a.value);
  };

  const categoryData = getCategoryData();
  const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];

  const getTopExpenses = () => {
    return activeTransactions
      .filter(t => {
        const d = new Date(t.date);
        if (reportType === 'daily') {
          return d.getMonth() === selectedMonth && d.getFullYear() === selectedYear;
        }
        return d.getFullYear() === selectedYear;
      })
      .filter(t => t.type === 'EXPENSE')
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10);
  };

  const topExpenses = getTopExpenses();

  // Dynamic list of available fiscal years from records + current year
  const availableYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear()]);
    activeTransactions.forEach(t => {
      if (t.date) {
        const y = new Date(t.date).getFullYear();
        if (!isNaN(y)) years.add(y);
      }
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [activeTransactions]);

  // Filtered transactions based on active report period, year, month, type, category & search query
  const filteredTransactions = useMemo(() => {
    return activeTransactions.filter(t => {
      if (!t.date) return false;
      const d = new Date(t.date);
      if (isNaN(d.getTime())) return false;

      // Year filter
      if (d.getFullYear() !== selectedYear) return false;

      // Month filter: applies in daily mode
      if (reportType === 'daily') {
        if (d.getMonth() !== selectedMonth) return false;
      }

      // Type filter (Income vs Expense)
      if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;

      // Category filter
      if (categoryFilter !== 'ALL') {
        const catName = (t.categoryName || '').trim().toLowerCase();
        const target = categoryFilter.trim().toLowerCase();
        if (catName !== target && t.categoryId?.toString() !== categoryFilter) {
          return false;
        }
      }

      // Description/Category search query
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchDesc = (t.description || '').toLowerCase().includes(q);
        const matchCat = (t.categoryName || '').toLowerCase().includes(q);
        if (!matchDesc && !matchCat) return false;
      }

    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [activeTransactions, selectedYear, selectedMonth, reportType, typeFilter, categoryFilter, searchQuery]);

  // Reset page when any filter criteria changes
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedYear, selectedMonth, reportType, typeFilter, categoryFilter, searchQuery]);

  const totalPages = Math.ceil(filteredTransactions.length / pageSize) || 1;
  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTransactions.slice(start, start + pageSize);
  }, [filteredTransactions, currentPage, pageSize]);

  // Export filtered transactions to downloadable Excel file
  const handleExportExcel = () => {
    if (filteredTransactions.length === 0) {
      setToastMessage('No filtered transactions available to export.');
      setTimeout(() => setToastMessage(''), 3500);
      return;
    }

    setIsExporting(true);
    try {
      // 1. Sheet 1: Filtered Transactions data rows
      const txRows = filteredTransactions.map((t, idx) => ({
        '#': idx + 1,
        'Date': t.date,
        'Type': t.type,
        'Category': t.categoryName || 'Uncategorized',
        'Description': t.description || '',
        'Amount': t.amount,
        'Status': t.status || 'ACTIVE'
      }));

      // Calculate totals for filtered transactions
      const totalIncome = filteredTransactions
        .filter(t => t.type === 'INCOME')
        .reduce((sum, t) => sum + t.amount, 0);
      const totalExpense = filteredTransactions
        .filter(t => t.type === 'EXPENSE')
        .reduce((sum, t) => sum + t.amount, 0);
      const netSavings = totalIncome - totalExpense;

      // Append summary footer rows
      txRows.push(
        { '#': '' as any, 'Date': '', 'Type': '', 'Category': '', 'Description': '', 'Amount': '' as any, 'Status': '' },
        { '#': '' as any, 'Date': 'TOTAL INCOME', 'Type': 'INCOME', 'Category': '', 'Description': `Total from ${filteredTransactions.filter(t => t.type === 'INCOME').length} income records`, 'Amount': totalIncome, 'Status': '' },
        { '#': '' as any, 'Date': 'TOTAL EXPENSE', 'Type': 'EXPENSE', 'Category': '', 'Description': `Total from ${filteredTransactions.filter(t => t.type === 'EXPENSE').length} expense records`, 'Amount': totalExpense, 'Status': '' },
        { '#': '' as any, 'Date': 'NET CASH FLOW', 'Type': netSavings >= 0 ? 'NET SURPLUS' : 'NET DEFICIT', 'Category': '', 'Description': 'Filtered Income minus Expenses', 'Amount': netSavings, 'Status': '' }
      );

      const wsTx = XLSX.utils.json_to_sheet(txRows);
      wsTx['!cols'] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 14 },
        { wch: 24 },
        { wch: 38 },
        { wch: 18 },
        { wch: 12 }
      ];

      // 2. Sheet 2: Category Breakdown from Filtered Data
      const catMap = new Map<string, { income: number; expense: number; count: number }>();
      filteredTransactions.forEach(t => {
        const cat = t.categoryName || 'Uncategorized';
        const cur = catMap.get(cat) || { income: 0, expense: 0, count: 0 };
        if (t.type === 'INCOME') cur.income += t.amount;
        else cur.expense += t.amount;
        cur.count += 1;
        catMap.set(cat, cur);
      });

      const catRows = Array.from(catMap.entries()).map(([cat, val]) => ({
        'Category': cat,
        'Transactions Count': val.count,
        'Income Amount': val.income,
        'Expense Amount': val.expense,
        'Net Total': val.income - val.expense
      }));
      const wsCat = XLSX.utils.json_to_sheet(catRows);
      wsCat['!cols'] = [
        { wch: 26 },
        { wch: 18 },
        { wch: 18 },
        { wch: 18 },
        { wch: 18 }
      ];

      // 3. Sheet 3: Filter Parameters & Metadata
      const monthName = new Date(selectedYear, selectedMonth).toLocaleString('default', { month: 'long' });
      const metaRows = [
        { 'Parameter': 'Report View', 'Value': reportType.toUpperCase() },
        { 'Parameter': 'Filtered Year', 'Value': selectedYear },
        { 'Parameter': 'Filtered Month', 'Value': reportType === 'daily' ? monthName : 'All Year' },
        { 'Parameter': 'Type Filter', 'Value': typeFilter },
        { 'Parameter': 'Category Filter', 'Value': categoryFilter },
        { 'Parameter': 'Search Query', 'Value': searchQuery || 'None' },
        { 'Parameter': 'Filtered Transactions Count', 'Value': filteredTransactions.length },
        { 'Parameter': 'Total Filtered Income', 'Value': totalIncome },
        { 'Parameter': 'Total Filtered Expense', 'Value': totalExpense },
        { 'Parameter': 'Net Savings', 'Value': netSavings },
        { 'Parameter': 'Export Timestamp', 'Value': new Date().toLocaleString() },
        { 'Parameter': 'Exported By', 'Value': user?.name || user?.email || 'User' }
      ];
      const wsMeta = XLSX.utils.json_to_sheet(metaRows);
      wsMeta['!cols'] = [{ wch: 28 }, { wch: 32 }];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, wsTx, 'Filtered Transactions');
      XLSX.utils.book_append_sheet(wb, wsCat, 'Category Breakdown');
      XLSX.utils.book_append_sheet(wb, wsMeta, 'Filter Info');

      const periodLabel = reportType === 'daily' ? `${selectedYear}_${monthName}` : `${selectedYear}`;
      const fileName = `filtered_transactions_${periodLabel}_${new Date().toISOString().split('T')[0]}.xlsx`;
      XLSX.writeFile(wb, fileName);

      setToastMessage(`Exported ${filteredTransactions.length} filtered transactions to ${fileName}`);
      setTimeout(() => setToastMessage(''), 5000);
    } catch (error) {
      console.error('Error generating Excel file:', error);
      setToastMessage('Failed to export Excel file. Please try again.');
      setTimeout(() => setToastMessage(''), 4000);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) {
      setToastMessage('No filtered transactions available to export.');
      setTimeout(() => setToastMessage(''), 3500);
      return;
    }

    const headers = ['#', 'Date', 'Type', 'Amount', 'Category', 'Description', 'Status'];
    const csvContent = [
      headers.join(','),
      ...filteredTransactions.map((t, idx) => [
        idx + 1,
        t.date,
        t.type,
        t.amount,
        `"${(t.categoryName || '').replace(/"/g, '""')}"`,
        `"${(t.description || '').replace(/"/g, '""')}"`,
        t.status || 'ACTIVE'
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `filtered_transactions_${selectedYear}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setToastMessage(`Exported ${filteredTransactions.length} transactions to CSV.`);
    setTimeout(() => setToastMessage(''), 4000);
  };

  const resetFilters = () => {
    setTypeFilter('ALL');
    setCategoryFilter('ALL');
    setSearchQuery('');
    setSelectedMonth(new Date().getMonth());
    setSelectedYear(new Date().getFullYear());
  };

  const hasActiveFilters = typeFilter !== 'ALL' || categoryFilter !== 'ALL' || searchQuery.trim() !== '';

  if (loading) return <div className="p-8 text-center text-muted-foreground">Loading reports...</div>;

  return (
    <div className="space-y-8 pb-12">
      {/* Toast Notification Banner */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-20 right-6 z-50 flex items-center gap-2.5 px-4 py-3 bg-emerald-600 text-white rounded-2xl shadow-xl text-sm font-medium"
          >
            <CheckCircle2 size={18} />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('reports', lang)}</h1>
          <p className="text-muted-foreground">Comprehensive financial analysis, visual reports, and data exports.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button 
            type="button"
            onClick={handleExportCsv}
            disabled={filteredTransactions.length === 0}
            className="flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
            title="Download filtered transactions as CSV file"
          >
            <Download size={15} /> CSV
          </button>
          <button 
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting || filteredTransactions.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white rounded-xl text-sm font-semibold transition-all shadow-md shadow-emerald-600/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            title="Download filtered transaction data as an Excel file (.xlsx)"
          >
            <FileSpreadsheet size={17} />
            <span>{isExporting ? 'Generating Excel...' : `Export Excel (${filteredTransactions.length})`}</span>
          </button>
        </div>
      </header>

      {/* Comprehensive Filter Toolbar */}
      <div className="p-4 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Period Selector */}
          <div className="flex p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl shrink-0">
            {(['daily', 'weekly', 'monthly'] as const).map((type) => (
              <button
                key={type}
                onClick={() => setReportType(type)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  reportType === type 
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs' 
                    : 'text-muted-foreground hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </button>
            ))}
          </div>

          {/* Date controls */}
          <div className="flex flex-wrap items-center gap-2">
            {reportType === 'daily' && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-750 rounded-xl text-xs">
                <Calendar size={14} className="text-zinc-400" />
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
                  className="bg-transparent border-none outline-none font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer"
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i} value={i} className="dark:bg-zinc-900">
                      {new Date(0, i).toLocaleString('default', { month: 'long' })}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-750 rounded-xl text-xs">
              <span className="text-zinc-400 font-medium">Year:</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                className="bg-transparent border-none outline-none font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer"
              >
                {availableYears.map(year => (
                  <option key={year} value={year} className="dark:bg-zinc-900">{year}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Secondary Filter Row: Type, Category, and Description Search */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs">
          {/* Type Filter */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-750 rounded-xl">
            <span className="text-zinc-400 font-medium">Type:</span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="bg-transparent border-none outline-none font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer"
            >
              <option value="ALL" className="dark:bg-zinc-900">All Types</option>
              <option value="INCOME" className="dark:bg-zinc-900">Income Only</option>
              <option value="EXPENSE" className="dark:bg-zinc-900">Expense Only</option>
            </select>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-750 rounded-xl">
            <span className="text-zinc-400 font-medium">Category:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-transparent border-none outline-none font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer max-w-[160px] truncate"
            >
              <option value="ALL" className="dark:bg-zinc-900">All Categories</option>
              {categories.map(c => (
                <option key={c.id} value={c.name} className="dark:bg-zinc-900">
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Search Input */}
          <div className="flex-1 min-w-[180px] relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              placeholder="Filter by description or tag..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-750 rounded-xl text-xs text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 outline-none focus:ring-1 focus:ring-zinc-900 dark:focus:ring-zinc-100"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="flex items-center gap-1 px-2.5 py-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
              title="Reset search and filters"
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          )}

          {/* Filtered count badge */}
          <div className="ml-auto text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-lg">
            Showing <span className="text-zinc-900 dark:text-zinc-100 font-bold">{filteredTransactions.length}</span> of {activeTransactions.length}
          </div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-8">
          {/* Main Chart */}
          {focusedReport !== 'annual' && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-6 bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm"
            >
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-lg font-bold">
                  {reportType === 'daily' ? 'Daily' : reportType === 'weekly' ? 'Weekly' : 'Monthly'} Cash Flow
                </h3>
                <div className="flex items-center gap-4 text-xs font-bold uppercase tracking-wider">
                  <div className="flex items-center gap-1.5 text-emerald-500">
                    <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
                    <span>Income</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-rose-500">
                    <div className="w-2 h-2 bg-rose-500 rounded-full"></div>
                    <span>Expense</span>
                  </div>
                </div>
              </div>
              <div className="h-[400px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis 
                      dataKey={reportType === 'weekly' ? 'label' : 'name'} 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#94a3b8' }}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#94a3b8' }}
                      tickFormatter={(value) => formatCurrency(value, currency, lang, { maximumFractionDigits: 0 })} 
                    />
                    <Tooltip 
                      cursor={{ fill: '#f8fafc' }}
                      contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)' }}
                      formatter={(value: number) => formatCurrency(value, currency, lang)}
                    />
                    <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} barSize={reportType === 'daily' ? 10 : 30} />
                    <Bar dataKey="expense" fill="#ef4444" radius={[6, 6, 0, 0]} barSize={reportType === 'daily' ? 10 : 30} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </motion.div>
          )}

          {focusedReport !== 'monthly' && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-6 bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm"
            >
              <h3 className="text-lg font-bold mb-8">Annual Monthly Breakdown ({selectedYear})</h3>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={getMonthlyData()} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis 
                      dataKey="name" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#94a3b8' }}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#94a3b8' }}
                      tickFormatter={(value) => formatCurrency(value, currency, lang, { maximumFractionDigits: 0 })} 
                    />
                    <Tooltip 
                      cursor={{ fill: '#f8fafc' }}
                      contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)' }}
                      formatter={(value: number) => formatCurrency(value, currency, lang)}
                    />
                    <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} barSize={20} />
                    <Bar dataKey="expense" fill="#ef4444" radius={[6, 6, 0, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </motion.div>
          )}


        </div>

        <div className="space-y-8">
          {/* Category Wise Expense */}
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="p-6 bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm"
          >
            <h3 className="text-lg font-bold mb-8">Category Wise Expense</h3>
            <div className="h-[300px] mb-8">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={90}
                    paddingAngle={8}
                    dataKey="value"
                  >
                    {categoryData.map((entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ borderRadius: '16px', border: 'none' }}
                    formatter={(value: number) => formatCurrency(value, currency, lang)} 
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-4">
              {categoryData.slice(0, 5).map((item, index) => (
                <div key={index} className="flex items-center justify-between group">
                  <div className="flex items-center gap-3">
                    <div className="w-3 h-3 rounded-full shadow-sm" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                    <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-white transition-colors">{item.name}</span>
                  </div>
                  <span className="text-sm font-bold">{formatCurrency(item.value, currency, lang)}</span>
                </div>
              ))}
              {categoryData.length > 5 && (
                <p className="text-center text-xs text-muted-foreground pt-2">
                  + {categoryData.length - 5} more categories
                </p>
              )}
            </div>
          </motion.div>

          {/* Summary Stats */}
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            className="p-8 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-3xl shadow-2xl relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 dark:bg-black/5 rounded-full -mr-16 -mt-16 blur-3xl"></div>
            <div className="relative z-10 space-y-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/10 dark:bg-black/10 rounded-xl">
                  <FileText size={20} />
                </div>
                <h3 className="font-bold text-lg">Period Summary</h3>
              </div>
              
              <div className="space-y-4">
                <div className="flex justify-between items-end">
                  <p className="text-sm font-medium opacity-60 uppercase tracking-widest">Total Income</p>
                  <p className="text-2xl font-black text-emerald-400 dark:text-emerald-600">
                    {formatCurrency(chartData.reduce((acc, d) => acc + d.income, 0), currency, lang)}
                  </p>
                </div>
                <div className="flex justify-between items-end">
                  <p className="text-sm font-medium opacity-60 uppercase tracking-widest">Total Expenses</p>
                  <p className="text-2xl font-black text-rose-400 dark:text-rose-600">
                    {formatCurrency(chartData.reduce((acc, d) => acc + d.expense, 0), currency, lang)}
                  </p>
                </div>
                <div className="pt-6 border-t border-white/10 dark:border-black/10 flex justify-between items-end">
                  <p className="text-sm font-medium opacity-60 uppercase tracking-widest">Net Savings</p>
                  <p className="text-3xl font-black">
                    {formatCurrency(
                      chartData.reduce((acc, d) => acc + d.income, 0) - chartData.reduce((acc, d) => acc + d.expense, 0), 
                      currency, lang
                    )}
                  </p>
                </div>
                {chartData.reduce((acc, d) => acc + d.income, 0) > 0 && (
                  <div className="flex justify-between items-center bg-white/5 dark:bg-black/5 p-4 rounded-2xl">
                    <p className="text-xs font-bold uppercase tracking-widest opacity-60">Savings Rate</p>
                    <p className="text-xl font-black text-emerald-400 dark:text-emerald-600">
                      {Math.round(((chartData.reduce((acc, d) => acc + d.income, 0) - chartData.reduce((acc, d) => acc + d.expense, 0)) / chartData.reduce((acc, d) => acc + d.income, 0)) * 100)}%
                    </p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Filtered Transactions Detailed Data Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden"
      >
        <div className="p-6 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Filtered Transaction Data
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                {filteredTransactions.length} records
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Review and inspect the exact filtered records included in your report before exporting.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExporting || filteredTransactions.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              title="Generate and download Excel file for current filters"
            >
              <FileSpreadsheet size={15} />
              <span>Download Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Quick summary strip */}
        <div className="grid grid-cols-3 divide-x divide-zinc-200 dark:divide-zinc-800 bg-zinc-50/60 dark:bg-zinc-850/40 text-center py-3 text-xs border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <span className="text-zinc-400 block text-[10px] uppercase font-semibold">Total Filtered Income</span>
            <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
              {formatCurrency(filteredTransactions.filter(t => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0), currency, lang)}
            </span>
          </div>
          <div>
            <span className="text-zinc-400 block text-[10px] uppercase font-semibold">Total Filtered Expenses</span>
            <span className="font-extrabold text-rose-600 dark:text-rose-400 text-sm">
              {formatCurrency(filteredTransactions.filter(t => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0), currency, lang)}
            </span>
          </div>
          <div>
            <span className="text-zinc-400 block text-[10px] uppercase font-semibold">Net Cash Flow</span>
            <span className={`font-extrabold text-sm ${
              filteredTransactions.filter(t => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0) - filteredTransactions.filter(t => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0) >= 0
                ? 'text-zinc-900 dark:text-zinc-100'
                : 'text-rose-600'
            }`}>
              {formatCurrency(
                filteredTransactions.filter(t => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0) - filteredTransactions.filter(t => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0),
                currency, lang
              )}
            </span>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 text-zinc-500 uppercase tracking-wider font-semibold">
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3">Type</th>
                <th className="px-6 py-3">Category</th>
                <th className="px-6 py-3">Description</th>
                <th className="px-6 py-3 text-right">Amount</th>
                <th className="px-6 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {paginatedTransactions.map((t) => (
                <tr key={t.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 transition-colors">
                  <td className="px-6 py-3 font-mono text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                    {t.date}
                  </td>
                  <td className="px-6 py-3 whitespace-nowrap">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      t.type === 'INCOME'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-400'
                    }`}>
                      {t.type}
                    </span>
                  </td>
                  <td className="px-6 py-3 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                    {t.categoryName || 'Uncategorized'}
                  </td>
                  <td className="px-6 py-3 text-zinc-600 dark:text-zinc-400 max-w-xs truncate">
                    {t.description || '-'}
                  </td>
                  <td className={`px-6 py-3 text-right font-bold whitespace-nowrap ${
                    t.type === 'INCOME' ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-900 dark:text-zinc-100'
                  }`}>
                    {t.type === 'INCOME' ? '+' : '-'}{formatCurrency(t.amount, currency, lang)}
                  </td>
                  <td className="px-6 py-3 text-center whitespace-nowrap">
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                      {t.status || 'ACTIVE'}
                    </span>
                  </td>
                </tr>
              ))}

              {filteredTransactions.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground italic">
                    No transactions match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500">
            <div>
              Showing {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, filteredTransactions.length)} of {filteredTransactions.length}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="p-1.5 border border-zinc-200 dark:border-zinc-800 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-2 font-medium">Page {currentPage} of {totalPages}</span>
              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="p-1.5 border border-zinc-200 dark:border-zinc-800 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
