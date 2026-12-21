import WorkOrder, { WorkOrderMini } from './workOrder';
import { WorkOrderBase } from './workOrderBase';
import File from './file';

export default interface Request extends WorkOrderBase {
  reviewTeamId?: number;
  reviewTeamName?: string;
  workshopSignedBy?: string;
  workshopSignedAt?: string;
  engineeringSignedBy?: string;
  engineeringSignedAt?: string;
  cancelled: boolean;
  cancellationReason: string | null;
  audioDescription: File;
  workOrder: WorkOrderMini;
  customId: string;
  contact: string;
}
