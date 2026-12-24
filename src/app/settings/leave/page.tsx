import { AnnualLeave } from "@/components/leave/balance";
import { SubPage } from "@/components/leave/settings";

/** Settings · the annual leave balance and its rules. */
export default function AnnualLeavePage() {
  return <SubPage title="Annual leave"><AnnualLeave /></SubPage>;
}
