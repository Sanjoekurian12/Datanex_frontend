import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClientService } from '../../core/services/api-client.service';
import {
  AnnotationMode,
  ClassRadar,
  Project,
  ProjectClass,
  ProjectMember,
  ProjectReferenceImage,
  ProjectUnlockResponse,
  UserSummary,
} from '../../shared/models/platform.model';

export interface CreateProjectPayload {
  name: string;
  description: string;
  guidelines?: string;
  annotation_type: AnnotationMode;
  classes: Array<{ name: string; color: string; description?: string }>;
}

@Injectable({ providedIn: 'root' })
export class ProjectsService {
  private readonly api = inject(ApiClientService);

  listProjects(): Observable<Project[]> {
    return this.api.get<Project[]>('/projects').pipe(map((res) => res.data ?? []));
  }

  listMyMemberships(): Observable<ProjectMember[]> {
    return this.api.get<ProjectMember[]>('/projects/my-memberships').pipe(map((res) => res.data ?? []));
  }

  createProject(payload: CreateProjectPayload): Observable<Project> {
    return this.api.post<Project>('/projects', payload).pipe(map((res) => res.data!));
  }

  getProject(id: string): Observable<Project> {
    return this.api.get<Project>(`/projects/${id}`).pipe(map((res) => res.data!));
  }

  deleteProject(id: string): Observable<void> {
    return this.api.delete<void>(`/projects/${id}`).pipe(map(() => undefined));
  }

  updateAnnotationType(projectId: string, annotationType: AnnotationMode): Observable<Project> {
    return this.api
      .patch<Project>(`/projects/${projectId}/annotation-type`, { annotation_type: annotationType })
      .pipe(map((res) => res.data!));
  }

  addClass(projectId: string, payload: { name: string; color: string; description?: string }): Observable<ProjectClass> {
    return this.api.post<ProjectClass>(`/projects/${projectId}/classes`, payload).pipe(map((res) => res.data!));
  }

  updateClass(
    projectId: string,
    classId: string,
    payload: { name: string; color: string; description?: string },
  ): Observable<ProjectClass> {
    return this.api
      .patch<ProjectClass>(`/projects/${projectId}/classes/${classId}`, payload)
      .pipe(map((res) => res.data!));
  }

  deleteClass(projectId: string, classId: string): Observable<void> {
    return this.api.delete<void>(`/projects/${projectId}/classes/${classId}`).pipe(map(() => undefined));
  }

  updateGuidelines(projectId: string, guidelines: string): Observable<Project> {
    return this.api.put<Project>(`/projects/${projectId}/guidelines`, { guidelines }).pipe(map((res) => res.data!));
  }

  uploadGuidelineImages(
    projectId: string,
    files: File[],
    kind: 'reference' | 'good' | 'avoid' = 'reference',
    caption = '',
  ): Observable<ProjectReferenceImage[]> {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    fd.append('kind', kind);
    if (caption.trim()) {
      fd.append('caption', caption.trim());
    }
    return this.api.post<ProjectReferenceImage[]>(`/projects/${projectId}/guidelines/images`, fd).pipe(map((res) => res.data ?? []));
  }

  deleteGuidelineImage(projectId: string, imageId: string): Observable<void> {
    return this.api.delete<void>(`/projects/${projectId}/guidelines/images/${imageId}`).pipe(map(() => undefined));
  }

  uploadClassImages(
    projectId: string,
    classId: string,
    files: File[],
    exampleType: 'reference' | 'good' | 'avoid' = 'reference',
    caption = '',
  ): Observable<ProjectReferenceImage[]> {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    fd.append('example_type', exampleType);
    if (caption.trim()) {
      fd.append('caption', caption.trim());
    }
    return this.api
      .post<ProjectReferenceImage[]>(`/projects/${projectId}/classes/${classId}/images`, fd)
      .pipe(map((res) => res.data ?? []));
  }

  deleteClassImage(projectId: string, classId: string, imageId: string): Observable<void> {
    return this.api
      .delete<void>(`/projects/${projectId}/classes/${classId}/images/${imageId}`)
      .pipe(map(() => undefined));
  }

  getClassRadar(projectId: string): Observable<ClassRadar> {
    return this.api.get<ClassRadar>(`/projects/${projectId}/class-radar`).pipe(map((res) => res.data!));
  }

  grantAccess(projectId: string, payload: { email?: string; user_id?: string; role?: 'admin' | 'collaborator' }): Observable<ProjectMember> {
    return this.api.post<ProjectMember>(`/projects/${projectId}/members`, payload).pipe(map((res) => res.data!));
  }

  requestAccess(projectId: string): Observable<ProjectMember> {
    return this.api.post<ProjectMember>(`/projects/${projectId}/request-access`, {}).pipe(map((res) => res.data!));
  }

  reviewMember(projectId: string, memberId: string, status: 'approved' | 'rejected'): Observable<ProjectMember> {
    return this.api.patch<ProjectMember>(`/projects/${projectId}/members/${memberId}`, { status }).pipe(map((res) => res.data!));
  }

  setMemberUploadPermission(projectId: string, memberId: string, canUpload: boolean): Observable<ProjectMember> {
    return this.api
      .patch<ProjectMember>(`/projects/${projectId}/members/${memberId}/upload-permission`, { can_upload: canUpload })
      .pipe(map((res) => res.data!));
  }

  setAllCollaboratorsUpload(projectId: string, canUpload: boolean): Observable<Project> {
    return this.api
      .patch<Project>(`/projects/${projectId}/collaborators/upload-permission`, { can_upload: canUpload })
      .pipe(map((res) => res.data!));
  }

  removeMember(projectId: string, memberId: string): Observable<void> {
    return this.api.delete<void>(`/projects/${projectId}/members/${memberId}`).pipe(map(() => undefined));
  }

  verifyAccessCode(projectId: string, accessCode: string): Observable<ProjectUnlockResponse> {
    return this.api
      .post<ProjectUnlockResponse>(`/projects/${projectId}/verify-access-code`, { access_code: accessCode })
      .pipe(map((res) => res.data!));
  }

  listUsers(role?: string): Observable<UserSummary[]> {
    return this.api.get<UserSummary[]>('/users', role ? { role } : undefined).pipe(map((res) => res.data ?? []));
  }

  updateUserRole(userId: string, role: 'admin' | 'collaborator'): Observable<UserSummary> {
    return this.api.patch<UserSummary>(`/users/${userId}/role`, { role }).pipe(map((res) => res.data!));
  }
}
