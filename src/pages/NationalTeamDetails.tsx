import { useParams } from 'react-router-dom';
import { TeamProfile } from './team/TeamProfile';

/** Perfil da seleção (mesmo componente do clube, em src/pages/team/TeamProfile.tsx). */
export function NationalTeamDetails() {
  const { id } = useParams<{ id: string }>();
  return <TeamProfile kind="national" teamId={id} key={id} />;
}
