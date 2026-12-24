import { useAuth } from "@/auth/AuthContext";
import { Wrapper } from "@/components/Wrapper";

/** Gemensam ram för handläggarnas sidor om anläggningar. */
export function AdminRam({ titel, children }: { titel: string; children: React.ReactElement }) {
  const { user } = useAuth();
  return (
    <Wrapper title={`Räddningstjänsten Medelpad - ${titel}`} logout={() => { window.location.href = "/api/saml/logout"; }} color="primary" user={user} showNav navType="admin">
      {children}
    </Wrapper>
  );
}
