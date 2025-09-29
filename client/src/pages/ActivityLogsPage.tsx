import { useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChevronLeft, ChevronRight, Search, Shield, Activity, Download } from "lucide-react";

interface ActivityLog {
  id: number;
  userId: number;
  employeeNumber: string;
  action: string;
  resourceType: string;
  resourceId: number;
  details: any;
  ipAddress: string;
  timestamp: string;
  companyId: number;
}

interface ActivityLogsResponse {
  logs: ActivityLog[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

async function fetchActivityLogs(page: number, pageSize: number, search?: string): Promise<ActivityLogsResponse> {
  const searchParam = search ? `&search=${encodeURIComponent(search)}` : '';
  const response = await fetch(`/api/activity-logs?page=${page}&pageSize=${pageSize}${searchParam}`, {
    credentials: "include",
  });
  
  if (!response.ok) {
    throw new Error("Failed to fetch activity logs");
  }
  
  return response.json();
}

function getActionColor(action: string): string {
  switch (action) {
    case 'login_success':
      return 'bg-green-500';
    case 'login_failed':
      return 'bg-red-500';
    case 'logout':
      return 'bg-blue-500';
    case 'create':
      return 'bg-green-500';
    case 'update':
      return 'bg-yellow-500';
    case 'delete':
      return 'bg-red-500';
    case 'export':
      return 'bg-purple-500';
    case 'bulk_import':
      return 'bg-indigo-500';
    default:
      return 'bg-gray-500';
  }
}

function formatAction(action: string): string {
  return action.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

function exportToCSV(logs: ActivityLog[], filename: string) {
  const headers = [
    'Timestamp',
    'Employee Number', 
    'Action',
    'Resource Type',
    'Resource ID',
    'IP Address',
    'Details'
  ];

  // Function to properly escape CSV fields
  const escapeCSVField = (field: string | number | null | undefined): string => {
    if (field === null || field === undefined) return '""';
    const stringField = String(field);
    // If field contains comma, quote, or newline, wrap in quotes and escape internal quotes
    if (stringField.includes(',') || stringField.includes('"') || stringField.includes('\n') || stringField.includes('\r')) {
      return `"${stringField.replace(/"/g, '""')}"`;
    }
    return `"${stringField}"`;
  };

  const csvContent = [
    headers.map(h => escapeCSVField(h)).join(','),
    ...logs.map(log => [
      escapeCSVField(format(new Date(log.timestamp), "yyyy-MM-dd HH:mm:ss")),
      escapeCSVField(log.employeeNumber || ''),
      escapeCSVField(formatAction(log.action)),
      escapeCSVField(log.resourceType || ''),
      escapeCSVField(log.resourceId || ''),
      escapeCSVField(log.ipAddress || ''),
      escapeCSVField(log.details ? (typeof log.details === 'string' ? log.details : JSON.stringify(log.details)) : '')
    ].join(','))
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function ActivityLogsPage() {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(50);
  const [searchTerm, setSearchTerm] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["activity-logs", currentPage, pageSize, searchTerm],
    queryFn: () => fetchActivityLogs(currentPage, pageSize, searchTerm),
  });



  // Search is now handled server-side
  const filteredLogs = data?.logs || [];

  const pagination = data?.pagination;

  return (
    <div className="container mx-auto p-6">
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="h-6 w-6" />
          <h1 className="text-3xl font-bold">Activity Logs</h1>
        </div>
        <p className="text-muted-foreground">
          Monitor user activities, logins, and system changes
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              System Activity
            </CardTitle>
            <div className="flex items-center gap-4">
              <Button
                onClick={async () => {
                  const filename = `activity-logs-${format(new Date(), 'yyyy-MM-dd-HHmm')}.csv`;
                  exportToCSV(filteredLogs, filename);
                  
                  // Log the export action
                  try {
                    await fetch('/api/activity-logs/export', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                      },
                      credentials: 'include',
                      body: JSON.stringify({
                        recordCount: filteredLogs.length,
                        searchTerm: searchTerm
                      }),
                    });
                    
                    // Refresh the activity logs to show the new export entry
                    queryClient.invalidateQueries({ queryKey: ["activity-logs"] });
                  } catch (error) {
                    console.error('Failed to log export action:', error);
                  }
                }}
                variant="outline"
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
              <div className="relative w-64">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  ref={searchInputRef}
                  placeholder="Search logs..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8"
                  autoComplete="off"
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Resource</TableHead>
                  <TableHead>IP Address</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                      <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                      <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                      <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                      <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                      <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                    </TableRow>
                  ))
                ) : filteredLogs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      {error ? 'Failed to load activity logs. Please try again.' : 
                       searchTerm ? `No activity logs found matching "${searchTerm}"` : 'No activity logs found'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="font-mono text-sm">
                        {format(new Date(log.timestamp), "yyyy-MM-dd HH:mm:ss")}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{log.employeeNumber}</div>
                      </TableCell>
                      <TableCell>
                        <Badge className={`${getActionColor(log.action)} text-white`}>
                          {formatAction(log.action)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium">{log.resourceType}</span>
                          {log.resourceId && (
                            <span className="text-sm text-muted-foreground">
                              ID: {log.resourceId}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {log.ipAddress}
                      </TableCell>
                      <TableCell>
                        {log.details && (
                          <div className="max-w-xs truncate text-sm text-muted-foreground">
                            {typeof log.details === 'string' 
                              ? log.details 
                              : JSON.stringify(log.details)
                            }
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {pagination && (
            <div className="flex items-center justify-between mt-4">
              <div className="text-sm text-muted-foreground">
                Showing {((pagination.page - 1) * pagination.pageSize) + 1} to{" "}
                {Math.min(pagination.page * pagination.pageSize, pagination.totalItems)} of{" "}
                {pagination.totalItems} entries
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage <= 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Button>
                <span className="text-sm">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(Math.min(pagination.totalPages, currentPage + 1))}
                  disabled={currentPage >= pagination.totalPages}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}