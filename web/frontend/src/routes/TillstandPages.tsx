import { useNavigate } from "react-router-dom";
import { apiService } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { Wrapper } from "@/components/Wrapper";
import { TillstandLista } from "@/components/tillstand/TillstandLista";

/** Mina tillstånd på Mina sidor och Tillstånd i handläggarstödet (Nytt i tjänsten). */
export function MinaTillstandPage() {
  const navigate = useNavigate();
  const { user, clear } = useAuth();
  async function logout() {
    await apiService.post("/citizen/logout");
    clear();
    navigate("/", { replace: true });
  }
  return (
    <Wrapper title="Räddningstjänsten Medelpad - Mina tillstånd" logout={logout} color="primary" user={user} showNav navType="citizen">
      <TillstandLista roll="citizen" />
    </Wrapper>
  );
}

export function AdminTillstandPage() {
  const { user } = useAuth();
  function logout() {
    window.location.href = "/api/saml/logout";
  }
  return (
    <Wrapper title="Räddningstjänsten Medelpad - Tillstånd" logout={logout} color="primary" user={user} showNav navType="admin">
      <TillstandLista roll="admin" />
    </Wrapper>
  );
}
