'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { apiList, errorMessage } from '@/lib/api';
import { formatDate, formatMoney, timeAgo } from '@/lib/format';
import { Customer } from '@/lib/types';
import {
  Badge,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  TableSkeleton,
} from '@/components/ui';

export default function CustomersPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiList<Customer>('/api/admin/customers', {
        query: { page, limit: 25, search: search || undefined },
      });
      setCustomers(result.items);
      setMeta({ total: result.meta.total, totalPages: result.meta.totalPages });
    } catch (err) {
      setError(errorMessage(err, 'Could not load customers'));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Everyone who has an account, ranked by how much they have spent."
      />

      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name, email or phone…"
          className="input pl-9"
        />
      </div>

      {loading ? (
        <TableSkeleton rows={8} cols={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No customers yet"
          description="Accounts appear here as soon as shoppers sign up."
        />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th className="text-right">Orders</th>
                  <th className="text-right">Total spent</th>
                  <th>Last order</th>
                  <th>Joined</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paper-sunk text-xs font-bold text-ink-muted">
                          {customer.name.slice(0, 1).toUpperCase()}
                        </span>
                        <Link
                          href={`/customers/${customer.id}`}
                          className="text-sm font-semibold hover:text-accent-600"
                        >
                          {customer.name}
                        </Link>
                      </div>
                    </td>
                    <td className="text-xs text-ink-muted">
                      {customer.email}
                      <br />
                      {customer.phone ?? '—'}
                    </td>
                    <td className="text-right text-sm font-semibold">{customer.orderCount}</td>
                    <td className="text-right text-sm font-bold">{formatMoney(customer.totalSpent)}</td>
                    <td className="text-xs text-ink-muted">
                      {customer.lastOrderAt ? timeAgo(customer.lastOrderAt) : 'Never'}
                    </td>
                    <td className="text-xs text-ink-muted">{formatDate(customer.joinedAt)}</td>
                    <td>
                      <Badge tone={customer.isActive ? 'success' : 'danger'} dot>
                        {customer.isActive ? 'Active' : 'Disabled'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination page={page} totalPages={meta.totalPages} total={meta.total} onChange={setPage} />
        </>
      )}
    </>
  );
}
