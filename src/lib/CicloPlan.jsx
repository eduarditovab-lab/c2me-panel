import { cicloDelPlan, fechaCorta } from "./planes";

function nombrePlan(user) {
  const nombre = String(user?.membresia || "").replace(/^Contact2me /i, "").trim();
  return nombre || "Plan";
}

export default function CicloPlan({ user }) {
  const ciclo = cicloDelPlan(user);
  if (!ciclo || ciclo.tipo === "sin") return null;

  const dias = ciclo.dias;
  if (ciclo.vencida) {
    return (
      <div className={`ciclo-plan ${ciclo.tipo} urgente`}>
        <span className="ciclo-plan-plan">{nombrePlan(user)}</span>
        <span>
          {ciclo.tipo === "demo" ? "La prueba venció el" : "El plan venció el"} <strong>{fechaCorta(ciclo.fin)}</strong>
        </span>
        <span className="ciclo-plan-dias">Pendiente de pago</span>
      </div>
    );
  }
  return (
    <div className={`ciclo-plan ${ciclo.tipo}${dias <= 3 ? " urgente" : ""}`}>
      <span className="ciclo-plan-plan">{nombrePlan(user)}</span>
      <span>
        {ciclo.tipo === "demo" ? "La prueba vence el" : "Vence el"} <strong>{fechaCorta(ciclo.fin)}</strong>
      </span>
      <span className="ciclo-plan-dias">
        {dias <= 1 ? "Último día" : `Quedan ${dias} días`}
      </span>
    </div>
  );
}
