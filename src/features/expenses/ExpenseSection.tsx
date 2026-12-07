import { useState, lazy, Suspense, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatMoney } from '../../utils/formatters.ts';
import { annualiseAmount, deannualiseToMonthly } from '../../domain/calculator.ts';
import { EXPENSE_CATEGORIES, isFixedExpense, summariseExpensesByType } from '../../domain/categories.ts';
import { ErrorBoundary } from '../../ui/ErrorBoundary.tsx';
import type { Expense, ExpenseCategory, Frequency, Partner } from '../../domain/types.ts';

const CashflowDonutChart = lazy(() =>
  import('./CashflowDonutChart.tsx').then((m) => ({ default: m.CashflowDonutChart }))
);

export interface ExpenseSectionProps {
  expenses?: Expense[];
  onUpdateExpenses: (updatedExpenses: Expense[]) => void;
  partners: Partner[];
}

export function ExpenseSection({ expenses = [], onUpdateExpenses, partners }: ExpenseSectionProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newFrequency, setNewFrequency] = useState<Frequency>('monthly');
  const [newCategory, setNewCategory] = useState<ExpenseCategory>('Living');
  const newAssignedTo = 'shared';
  const [activeFilter, setActiveFilter] = useState('all');

  const p1Name = partners?.[0]?.name || 'Alex';
  const p2Name = partners?.[1]?.name || 'Sam';

  const handleAddExpense = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsedAmount = Number(newAmount);
    if (!newLabel.trim() || !newAmount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return;
    }

    const newExpense: Expense = {
      id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: newLabel.trim(),
      amount: parsedAmount,
      frequency: newFrequency,
      assignedTo: newAssignedTo,
      category: newCategory.trim() || 'General'
    };

    onUpdateExpenses([...expenses, newExpense]);
    setNewLabel('');
    setNewAmount('');
  };

  const handleDeleteExpense = (id: string) => {
    onUpdateExpenses(expenses.filter((exp) => exp.id !== id));
  };

  const { totalMonthly: totalMonthlyOutgoings } = summariseExpensesByType(expenses);

  const filteredExpenses = expenses.filter((exp) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'fixed') return isFixedExpense(exp);
    if (activeFilter === 'p1') return exp.assignedTo === 'p1';
    if (activeFilter === 'p2') return exp.assignedTo === 'p2';
    return (exp.category || 'General').toLowerCase() === activeFilter.toLowerCase();
  });

  return (
    <section className="section-panel" aria-label="Household Spending">
      {/* Title & Total Subtitle */}
      <div className="expenses-title-row">
        <h2 className="expenses-main-title">Expenses</h2>
        <div className="expenses-sub-row">
          <div className="expenses-total-amt">{formatMoney(totalMonthlyOutgoings)} / mo</div>
          <div className="expenses-count-tag">· {expenses.length} outgoings</div>
        </div>
      </div>

      {/* Visual Category Breakdown Donut Chart */}
      <ErrorBoundary variant="widget" title="Chart unavailable">
        <Suspense fallback={<div className="donut-chart-placeholder">Loading chart...</div>}>
          <CashflowDonutChart
            expenses={expenses}
            activeCategory={activeFilter}
            onSelectCategory={(cat) =>
              setActiveFilter((prev) => (prev.toLowerCase() === cat.toLowerCase() ? 'all' : cat))
            }
          />
        </Suspense>
      </ErrorBoundary>

      {/* Category Filter Pills */}
      <div className="category-filter-row" role="group" aria-label="Expense category filters">
        <button
          type="button"
          className={`cat-filter-btn ${activeFilter === 'all' ? 'active' : ''}`}
          aria-pressed={activeFilter === 'all'}
          onClick={() => setActiveFilter('all')}
        >
          All {expenses.length}
        </button>
        <button
          type="button"
          className={`cat-filter-btn ${activeFilter === 'fixed' ? 'active' : ''}`}
          aria-pressed={activeFilter === 'fixed'}
          onClick={() => setActiveFilter('fixed')}
        >
          Fixed
        </button>
        <button
          type="button"
          className={`cat-filter-btn ${activeFilter === 'p1' ? 'active' : ''}`}
          aria-pressed={activeFilter === 'p1'}
          onClick={() => setActiveFilter('p1')}
        >
          {p1Name}
        </button>
        <button
          type="button"
          className={`cat-filter-btn ${activeFilter === 'p2' ? 'active' : ''}`}
          aria-pressed={activeFilter === 'p2'}
          onClick={() => setActiveFilter('p2')}
        >
          {p2Name}
        </button>
        {activeFilter !== 'all' &&
          activeFilter !== 'fixed' &&
          activeFilter !== 'p1' &&
          activeFilter !== 'p2' && (
            <button
              type="button"
              className="cat-filter-btn active"
              aria-pressed={true}
              aria-label={`Clear ${activeFilter} filter`}
              onClick={() => setActiveFilter('all')}
            >
              {activeFilter} ✕
            </button>
          )}
      </div>

      {/* Ranked Expense Items List */}
      <div className="expenses-cards-list">
        {filteredExpenses.map((exp) => {
          const monthlyVal = deannualiseToMonthly(annualiseAmount(exp.amount, exp.frequency));
          const pct =
            totalMonthlyOutgoings > 0 ? Math.round((monthlyVal / totalMonthlyOutgoings) * 100) : 0;
          const isFixed = isFixedExpense(exp);

          return (
            <div key={exp.id} className="expense-card-item">
              <div className="expense-card-main">
                <div className="expense-label-row">
                  <span className="expense-card-name">{exp.label}</span>
                  {exp.assignedTo !== 'shared' && (
                    <span className="expense-assignee-tag">
                      {exp.assignedTo === 'p1' ? p1Name : p2Name}
                    </span>
                  )}
                </div>

                <div className="expense-card-meta">
                  {exp.frequency === 'monthly'
                    ? 'Monthly'
                    : `${formatMoney(exp.amount)} ${exp.frequency}`}{' '}
                  · {exp.assignedTo === 'shared' ? 'shared 50/50' : 'personal'} ·{' '}
                  {exp.category || 'General'}
                </div>

                <div className="expense-card-progress">
                  <div
                    className="expense-progress-bar"
                    style={{
                      width: `${pct}%`,
                      background: isFixed ? 'var(--amber)' : 'var(--slate-dim)'
                    }}
                  />
                </div>
              </div>

              <div className="expense-card-right">
                <div className="expense-card-amount">{formatMoney(monthlyVal)}</div>
                <div className="expense-card-pct">{pct}%</div>
              </div>

              <button
                type="button"
                className="btn btn-ghost btn-sm expense-delete-btn"
                onClick={() => handleDeleteExpense(exp.id)}
                title="Delete item"
                aria-label={`Delete ${exp.label}`}
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Add Expense Form / Sheet */}
      <form onSubmit={handleAddExpense} className="add-expense-box" style={{ marginTop: '0.5rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="input-field"
            aria-label="Expense description"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="e.g. Rent, Groceries, Electricity"
            style={{
              flex: '1.5',
              minWidth: '150px'
            }}
            required
          />

          <input
            type="number"
            min="0"
            step="10"
            className="input-field"
            aria-label="Expense amount"
            value={newAmount}
            onChange={(e) => setNewAmount(e.target.value)}
            placeholder="0"
            style={{
              width: '90px'
            }}
            required
          />

          <select
            className="select-field"
            aria-label="Expense frequency"
            value={newFrequency}
            onChange={(e) => setNewFrequency(e.target.value as Frequency)}
          >
            <option value="monthly">per month</option>
            <option value="weekly">per week</option>
            <option value="fortnightly">per fortnight</option>
            <option value="annual">per year</option>
          </select>

          <select
            className="select-field"
            aria-label="Expense category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as ExpenseCategory)}
          >
            {EXPENSE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>

          <button type="submit" className="btn btn-primary">
            <Plus size={16} aria-hidden="true" /> Add
          </button>
        </div>
      </form>
    </section>
  );
}
