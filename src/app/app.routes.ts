import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    canActivate: [guestGuard],
    data: { initialTab: 'login' },
    loadComponent: () =>
      import('./core/auth/landing-auth/landing-auth.component').then((m) => m.LandingAuthComponent),
  },
  {
    path: 'auth/login',
    canActivate: [guestGuard],
    data: { initialTab: 'login' },
    loadComponent: () =>
      import('./core/auth/landing-auth/landing-auth.component').then((m) => m.LandingAuthComponent),
  },
  {
    path: 'auth/register',
    canActivate: [guestGuard],
    data: { initialTab: 'register' },
    loadComponent: () =>
      import('./core/auth/landing-auth/landing-auth.component').then((m) => m.LandingAuthComponent),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layouts/user-layout/user-layout.component').then((m) => m.UserLayoutComponent),
    children: [
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'projects',
        loadComponent: () =>
          import('./features/projects/projects-list.component').then((m) => m.ProjectsListComponent),
      },
      {
        path: 'projects/:id',
        loadComponent: () =>
          import('./features/projects/project-detail.component').then((m) => m.ProjectDetailComponent),
      },
      {
        path: 'data-review',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/contributions/contributions.component').then((m) => m.ContributionsComponent),
      },
      {
        path: 'data-control',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/contributions/data-control.component').then((m) => m.DataControlComponent),
      },
      {
        path: 'annotations',
        loadComponent: () =>
          import('./features/annotations/annotations.component').then((m) => m.AnnotationsComponent),
      },
      {
        path: 'annotations/:itemId',
        canDeactivate: [
          (component: { ensureDraftSaved?: () => Promise<boolean> | boolean }) =>
            component?.ensureDraftSaved ? component.ensureDraftSaved() : true,
        ],
        loadComponent: () =>
          import('./features/annotations/annotation-studio.component').then((m) => m.AnnotationStudioComponent),
      },
      {
        path: 'reviews',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/reviews/reviews.component').then((m) => m.ReviewsComponent),
      },
      {
        path: 'datasets',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/datasets/datasets-list.component').then((m) => m.DatasetsListComponent),
      },
      {
        path: 'my-activity',
        loadComponent: () =>
          import('./features/contributions/my-activity.component').then((m) => m.MyActivityComponent),
      },
      {
        path: 'users',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/users/users-roles.component').then((m) => m.UsersRolesComponent),
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/users/profile.component').then((m) => m.ProfileComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
