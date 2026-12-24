import { Alert, AlertTitle, Typography } from "@mui/material";
import { ReactNode } from "react";

type DemoAlertProps = { title: string; children?: ReactNode; mt?: number };

const DemoAlert = ({ title, children, mt = 2 }: DemoAlertProps) => {
  return (
    <Alert variant='outlined' sx={{ mt }} severity='info'>
      <AlertTitle>{title}</AlertTitle>
      <Typography>
        Tjänsten är under utveckling. Den förändras kontinuerligt och kan ibland vara
        trasig.
      </Typography>
      <Typography>
        All data är påhittad och kan nollställas mellan testomgångarna.
      </Typography>
      {children}
    </Alert>
  );
};

export default DemoAlert;
