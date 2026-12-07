import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { formatMoney } from '../../utils/formatters.ts';
import { annualiseAmount, deannualiseToMonthly } from '../../domain/calculator.ts';
import type { Expense } from '../../domain/types.ts';

const CATEGORY_COLORS: Record<string, string> = {
  Housing: '#165B46',
  Living: '#3D8B74',
  Transport: '#4A6B82',
  Insurance: '#C2653A',
  Personal: '#C9963B',
  Debt: '#A93849',
  Childcare: '#6D597A',
  General: '#7F8882'
};

interface DonutSliceData {
  name: string;
  value: number;
  color: string;
}

interface DonutTooltipPayloadItem {
  name?: string;
  value?: number;
  payload?: DonutSliceData;
}

interface CustomDonutTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<DonutTooltipPayloadItem>;
  totalMonthlySpend: number;
}

function CustomDonutTooltip({ active, payload, totalMonthlySpend }: CustomDonutTooltipProps) {
  if (active && payload && payload.length) {
    const item = payload[0];
    const val = item.value ?? 0;
    const pct = totalMonthlySpend > 0 ? Math.round((val / totalMonthlySpend) * 100) : 0;
    return (
      <div className="custom-chart-tooltip">
        <div className="tooltip-cat-title" style={{ color: 'var(--text-main)' }}>
          <span style={{ color: item.payload?.color }} aria-hidden="true">
            ●{' '}
          </span>
          {item.name}
        </div>
        <div className="tooltip-cat-value">{formatMoney(val)} /mo</div>
        <div className="tooltip-row" style={{ color: 'var(--text-secondary)' }}>
          <span>Share of spending:</span>
          <strong>{pct}%</strong>
        </div>
      </div>
    );
  }
  return null;
}

export interface CashflowDonutChartProps {
  expenses?: Expense[];
  activeCategory?: string;
  onSelectCategory?: (category: string) => void;
}

export function CashflowDonutChart({
  expenses = [],
  activeCategory = 'all',
  onSelectCategory
}: CashflowDonutChartProps) {
  if (!expenses || expenses.length === 0) {
    return <div className="donut-chart-placeholder">No expense data to display chart.</div>;
  }

  const categoryTotals = expenses.reduce<Record<string, number>>((acc, exp) => {
    const monthlyVal = deannualiseToMonthly(annualiseAmount(exp.amount, exp.frequency));
    const cat = exp.category || 'General';
    acc[cat] = (acc[cat] || 0) + monthlyVal;
    return acc;
  }, {});

  const data: DonutSliceData[] = Object.keys(categoryTotals)
    .map((cat) => ({
      name: cat,
      value: Math.round(categoryTotals[cat]),
      color: CATEGORY_COLORS[cat] || '#7F8882'
    }))
    .filter((item) => item.value > 0);

  const totalMonthlySpend = data.reduce((sum, item) => sum + item.value, 0);
  const activeItem =
    activeCategory !== 'all'
      ? data.find((d) => d.name.toLowerCase() === activeCategory.toLowerCase()) || null
      : null;

  const handleSliceClick = (entry: { name?: string }) => {
    if (onSelectCategory && entry?.name) {
      onSelectCategory(entry.name);
    }
  };

  return (
    <div className="donut-chart-wrapper" aria-label="Expenses category donut chart">
      <div style={{ position: 'relative', width: '100%', height: 220 }}>
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={58}
              outerRadius={82}
              paddingAngle={3}
              dataKey="value"
              stroke="#FFFFFF"
              strokeWidth={2}
              onClick={handleSliceClick}
              cursor="pointer"
            >
              {data.map((entry, index) => {
                const isSelected = !activeItem || activeItem.name === entry.name;
                return (
                  <Cell
                    key={`cell-${index}`}
                    fill={entry.color}
                    opacity={isSelected ? 1 : 0.35}
                    style={{ outline: 'none', transition: 'opacity 0.2s ease' }}
                  />
                );
              })}
            </Pie>
            <Tooltip content={<CustomDonutTooltip totalMonthlySpend={totalMonthlySpend} />} />
          </PieChart>
        </ResponsiveContainer>

        {/* Center Readout Metric */}
        <div className="donut-center-metric">
          <div className="donut-center-label">{activeItem ? activeItem.name : 'Total Out'}</div>
          <div className="donut-center-value">
            {formatMoney(activeItem ? activeItem.value : totalMonthlySpend)}
          </div>
        </div>
      </div>

      {/* Chart Legend with interactive filtering */}
      <div className="donut-legend-grid">
        {data.map((item) => {
          const isActive =
            activeCategory !== 'all' && activeCategory.toLowerCase() === item.name.toLowerCase();
          return (
            <button
              key={item.name}
              type="button"
              className={`legend-item ${isActive ? 'active' : ''}`}
              aria-pressed={isActive}
              onClick={() => onSelectCategory && onSelectCategory(item.name)}
              title={`Filter by ${item.name}`}
            >
              <span className="legend-dot" style={{ backgroundColor: item.color }} aria-hidden="true" />
              <span className="legend-name">{item.name}</span>
              <span className="legend-val">{formatMoney(item.value)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
