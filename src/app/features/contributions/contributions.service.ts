import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClientService } from '../../core/services/api-client.service';
import {
  AnnotationBatch,
  BulkActionResult,
  ClientUploadMeta,
  DataItem,
  DataItemFingerprint,
  DataItemTimeline,
  MyActivity,
  ProjectAssignmentOverview,
} from '../../shared/models/platform.model';

@Injectable({ providedIn: 'root' })
export class ContributionsService {
  private readonly api = inject(ApiClientService);

  listProjectFingerprints(projectId: string): Observable<DataItemFingerprint[]> {
    return this.api
      .get<DataItemFingerprint[]>(`/projects/${projectId}/data/fingerprints`)
      .pipe(map((res) => res.data ?? []));
  }

  uploadData(
    projectId: string,
    files: File[],
    uploadMetadata?: ClientUploadMeta[],
    deferReview = false,
  ): Observable<DataItem[]> {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file, file.name);
    }
    if (uploadMetadata && uploadMetadata.length > 0) {
      formData.append('upload_metadata', JSON.stringify(uploadMetadata));
    }
    if (deferReview) {
      formData.append('defer_review', 'true');
    }
    return this.api.post<DataItem[]>(`/projects/${projectId}/data`, formData).pipe(map((res) => res.data ?? []));
  }

  submitForDataReview(itemIds: string[]): Observable<BulkActionResult> {
    return this.api
      .post<BulkActionResult>('/contributions/submit-review', { item_ids: itemIds })
      .pipe(map((res) => res.data!));
  }

  listProjectData(projectId: string, status?: string): Observable<DataItem[]> {
    return this.api
      .get<DataItem[]>(`/projects/${projectId}/data`, status ? { status } : undefined)
      .pipe(map((res) => res.data ?? []));
  }

  listPendingDataReview(projectId?: string): Observable<DataItem[]> {
    return this.api
      .get<DataItem[]>('/contributions/pending', projectId ? { project_id: projectId } : undefined)
      .pipe(map((res) => res.data ?? []));
  }

  listLedger(params?: {
    project_id?: string;
    status?: string;
    search?: string;
    annotator_id?: string;
  }): Observable<DataItem[]> {
    const query: Record<string, string> = {};
    if (params?.project_id) query['project_id'] = params.project_id;
    if (params?.status) query['status'] = params.status;
    if (params?.search) query['search'] = params.search;
    if (params?.annotator_id) query['annotator_id'] = params.annotator_id;
    return this.api.get<DataItem[]>('/contributions/ledger', query).pipe(map((res) => res.data ?? []));
  }

  getTimeline(itemId: string): Observable<DataItemTimeline> {
    return this.api.get<DataItemTimeline>(`/contributions/${itemId}/timeline`).pipe(map((res) => res.data!));
  }

  getMyActivity(): Observable<MyActivity> {
    return this.api.get<MyActivity>('/contributions/my-activity').pipe(map((res) => res.data!));
  }

  reviewDataItem(itemId: string, action: 'approve' | 'reject', note?: string): Observable<DataItem> {
    return this.api
      .patch<DataItem>(`/contributions/${itemId}/review`, { action, note: note ?? '' })
      .pipe(map((res) => res.data!));
  }

  bulkReviewDataItems(itemIds: string[], action: 'approve' | 'reject', note?: string): Observable<BulkActionResult> {
    return this.api
      .post<BulkActionResult>('/contributions/bulk-review', {
        item_ids: itemIds,
        action,
        note: note ?? '',
      })
      .pipe(map((res) => res.data!));
  }

  overrideStatus(
    itemId: string,
    status: 'pending_data_review' | 'unannotated' | 'changes_requested' | 'rejected',
    note?: string,
  ): Observable<DataItem> {
    return this.api
      .patch<DataItem>(`/contributions/${itemId}/status`, { status, note: note ?? '' })
      .pipe(map((res) => res.data!));
  }

  bulkOverrideStatus(
    itemIds: string[],
    status: 'pending_data_review' | 'unannotated' | 'changes_requested' | 'rejected',
    note?: string,
  ): Observable<BulkActionResult> {
    return this.api
      .post<BulkActionResult>('/contributions/bulk-status', {
        item_ids: itemIds,
        status,
        note: note ?? '',
      })
      .pipe(map((res) => res.data!));
  }

  deleteDataItem(itemId: string): Observable<void> {
    return this.api.delete<void>(`/contributions/${itemId}`).pipe(map(() => undefined));
  }

  bulkDeleteDataItems(itemIds: string[]): Observable<{ deleted_count: number }> {
    return this.api
      .post<{ deleted_count: number }>('/contributions/bulk-delete', { item_ids: itemIds })
      .pipe(map((res) => res.data ?? { deleted_count: itemIds.length }));
  }

  getProjectAssignments(projectId: string): Observable<ProjectAssignmentOverview> {
    return this.api
      .get<ProjectAssignmentOverview>(`/projects/${projectId}/assignments`)
      .pipe(map((res) => res.data!));
  }

  assignBatch(
    projectId: string,
    payload: { assignee_id: string; count: number; notes?: string; item_ids?: string[] },
  ): Observable<AnnotationBatch> {
    return this.api
      .post<AnnotationBatch>(`/projects/${projectId}/assignments`, payload)
      .pipe(map((res) => res.data!));
  }

  recallBatch(projectId: string, batchId: string): Observable<void> {
    return this.api
      .delete<void>(`/projects/${projectId}/assignments/${batchId}`)
      .pipe(map(() => undefined));
  }

  listMyBatches(projectId?: string, status?: string): Observable<AnnotationBatch[]> {
    const query: Record<string, string> = {};
    if (projectId) query['project_id'] = projectId;
    if (status) query['status'] = status;
    return this.api
      .get<AnnotationBatch[]>('/contributions/my-batches', Object.keys(query).length ? query : undefined)
      .pipe(map((res) => res.data ?? []));
  }

  acceptBatch(batchId: string): Observable<AnnotationBatch> {
    return this.api
      .post<AnnotationBatch>(`/contributions/batches/${batchId}/accept`, {})
      .pipe(map((res) => res.data!));
  }
}
