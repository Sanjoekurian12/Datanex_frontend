export interface NavItem {
  label: string;
  route: string;
  icon: string;
  badge?: string | number;
  section: 'workspace' | 'pipeline' | 'admin';
}
