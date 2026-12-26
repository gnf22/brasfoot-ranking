import { useParams } from 'react-router-dom';
import { TeamProfile } from './team/TeamProfile';

/** Perfil do clube (mesmo componente da seleção, em src/pages/team/TeamProfile.tsx). */
export function TeamDetails() {
  const { id } = useParams<{ id: string }>();
  return <TeamProfile kind="club" teamId={id} key={id} />;
}
