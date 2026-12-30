import { Chip } from "@mui/material";
import type { TillstandRemiss } from "@/api/api-service";

const sv = (d?: string) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");

/** När remissen skickades, eller att den bara är registrerad eller simulerad. */
export function Utskick({ remiss }: { remiss: TillstandRemiss }) {
  if (remiss.utskick === "SKICKAD") return <>skickad {sv(remiss.sentAt)}</>;
  return (
    <>
      registrerad {sv(remiss.sentAt)}
      {remiss.utskick === "SIMULERAD" && <Chip component="span" size="small" color="warning" variant="outlined" label="Simulerad, inget har skickats" sx={{ ml: 1 }} />}
    </>
  );
}
