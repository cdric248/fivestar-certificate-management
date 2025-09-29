import { Button } from "../button";
import { EnrollmentReportButton } from "./EnrollmentReportButton";
import { Pencil, Trash, Users, CheckSquare } from "lucide-react";
import { Link } from "wouter";
import type { User } from "@db/schema";

interface TrainingActionButtonsProps {
  session: any;
  user: User | null;
  onEdit: (session: any) => void;
  onDelete: (session: any) => void;
  onManageEnrollment: (session: any) => void;
}

export function TrainingActionButtons({
  session,
  user,
  onEdit,
  onDelete,
  onManageEnrollment,
}: TrainingActionButtonsProps) {
  return (
    <div className="flex items-center gap-2">
      {(user?.role === "master_admin" || user?.role === "company_admin") && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onManageEnrollment(session)}
          className="flex items-center"
        >
          <Users className="h-4 w-4 mr-2" />
          Manage Enrollment
        </Button>
      )}

      {(user?.role === "master_admin" || user?.role === "company_admin") && (
        <Link href={`/training-sessions/${session.id}/complete`}>
          <Button
            variant="outline"
            size="sm"
            className="flex items-center"
          >
            <CheckSquare className="h-4 w-4 mr-2" />
            Mark Complete
          </Button>
        </Link>
      )}

      <EnrollmentReportButton 
        sessionId={session.id} 
        sessionName={session.name}
      />

      {(user?.role === "master_admin" || user?.role === "company_admin") && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onEdit(session)}
          className="flex items-center"
        >
          <Pencil className="h-4 w-4 mr-2" />
          Edit
        </Button>
      )}

      {(user?.role === "master_admin" || user?.role === "company_admin") && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onDelete(session)}
          className="flex items-center"
        >
          <Trash className="h-4 w-4 mr-2" />
          Delete
        </Button>
      )}
    </div>
  );
}