import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClientService } from '../../core/services/api-client.service';
import {
  AnnotationMode,
  DataItem,
  DataItemWorkspace,
  GeometryPayload,
  PendingAnnotationReviewItem,
} from '../../shared/models/platform.model';

export interface SaveAnnotationInput {
  class_id: string;
  mode: AnnotationMode;
  geometry: GeometryPayload;
  notes?: string;
}

@Injectable({ providedIn: 'root' })
export class AnnotationsService {
  private readonly api = inject(ApiClientService);

  getWorkspace(itemId: string): Observable<DataItemWorkspace> {
    return this.api.get<DataItemWorkspace>(`/annotations/data-items/${itemId}`).pipe(map((res) => res.data!));
  }

  saveAnnotations(itemId: string, submit: boolean, annotations: SaveAnnotationInput[]): Observable<DataItemWorkspace> {
    return this.api
      .put<DataItemWorkspace>(`/annotations/data-items/${itemId}`, { submit, annotations })
      .pipe(map((res) => res.data!));
  }

  listPendingReviews(projectId?: string): Observable<PendingAnnotationReviewItem[]> {
    return this.api
      .get<PendingAnnotationReviewItem[]>('/reviews/pending', projectId ? { project_id: projectId } : undefined)
      .pipe(map((res) => res.data ?? []));
  }

  reviewAnnotations(itemId: string, action: 'approve' | 'reject', note?: string): Observable<DataItem> {
    return this.api
      .patch<DataItem>(`/reviews/${itemId}`, { action, note: note ?? '' })
      .pipe(map((res) => res.data!));
  }
}
