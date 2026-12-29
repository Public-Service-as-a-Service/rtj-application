/**
 * Permit (tillstånd) module — the issued LBE permit with a validity period and conditions.
 *
 * <p>
 * Shared, type-agnostic and keyed by {@code errand_id} (like {@code decisions}): a brandfarlig-vara
 * or explosiv-vara errand issues a permit when the tillståndsbeslut is taken. Captures what the flat
 * {@code Decision} cannot — {@code validFrom}/{@code validUntil} (giltighetstid), {@code conditions}
 * (villkor) and a lifecycle {@code status} (ACTIVE → REVOKED for återkallande enligt 20 § LBE).
 * </p>
 *
 * <p>
 * The validity period and the fixed end dates come from the förbund's file, see
 * {@link se.sundsvall.rtjmanagement.forbund.Giltighet}. Explosiv vara: at most 3 år (19 b § LBE).
 * </p>
 *
 * <p>
 * Accessed over REST (no cross-module Java dependency); depends only on the exposed {@code core} errand
 * layer and {@code forbund}, so it stays inside its module boundary.
 * </p>
 */
@ApplicationModule(displayName = "Permits")
package se.sundsvall.rtjmanagement.permit;

import org.springframework.modulith.ApplicationModule;
