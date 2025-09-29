import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Building } from "lucide-react";
import { useLocation } from "wouter";

interface CompanyStats {
  companyId: number;
  companyName: string;
  totalCertificates: number;
  activeCertificates: number;
  expiringSoonCount: number;
  employeeCount: number;
}

interface CompanyStatsProps {
  stats: CompanyStats[];
}

export default function CompanyCertStats({ stats }: CompanyStatsProps) {
  const [, setLocation] = useLocation();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building className="h-5 w-5" />
          Company Certification Overview
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Company</TableHead>
              <TableHead className="text-right">Total Certs</TableHead>
              <TableHead className="text-right">Active</TableHead>
              <TableHead className="text-right">Expiring Soon</TableHead>
              <TableHead className="text-right">Employees</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {stats.map((company) => (
              <TableRow
                key={company.companyId}
                className="cursor-pointer hover:bg-accent"
                onClick={() => setLocation(`/companies/${company.companyId}/certificates`)}
              >
                <TableCell className="font-medium">{company.companyName}</TableCell>
                <TableCell className="text-right">{company.totalCertificates}</TableCell>
                <TableCell className="text-right text-green-600">
                  {company.activeCertificates}
                </TableCell>
                <TableCell className="text-right text-yellow-600">
                  {company.expiringSoonCount > 0 ? company.expiringSoonCount : "-"}
                </TableCell>
                <TableCell className="text-right">{company.employeeCount}</TableCell>
              </TableRow>
            ))}
            {stats.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                  No companies found
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}