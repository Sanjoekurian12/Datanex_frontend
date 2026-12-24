import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClientService } from '../../core/services/api-client.service';
import {
  DashboardSummary,
  DatasetDetail,
  DatasetSummary,
  DatasetVersion,
} from '../../shared/models/platform.model';

export interface CreateDatasetVersionPayload {
  notes?: string;
  train_percent: number;
  valid_percent: number;
  test_percent: number;
  shuffle: boolean;
}

@Injectable({ providedIn: 'root' })
export class DatasetsService {
  private readonly api = inject(ApiClientService);

  getDashboardSummary(): Observable<DashboardSummary> {
    return this.api.get<DashboardSummary>('/dashboard/summary').pipe(map((res) => res.data!));
  }

  listDatasets(): Observable<DatasetSummary[]> {
    return this.api.get<DatasetSummary[]>('/datasets').pipe(map((res) => res.data ?? []));
  }

  getDatasetDetail(projectId: string): Observable<DatasetDetail> {
    return this.api.get<DatasetDetail>(`/datasets/${projectId}`).pipe(map((res) => res.data!));
  }

  exportDataset(projectId: string, format: 'json' | 'coco'): Observable<unknown> {
    return this.api.get<unknown>(`/datasets/${projectId}/export`, { format }).pipe(map((res) => res.data));
  }

  exportDatasetZip(projectId: string): Observable<Blob> {
    return this.api.getBlob(`/datasets/${projectId}/export`, { format: 'yolo' });
  }

  listVersions(projectId: string): Observable<DatasetVersion[]> {
    return this.api.get<DatasetVersion[]>(`/datasets/${projectId}/versions`).pipe(map((res) => res.data ?? []));
  }

  createVersion(projectId: string, payload: CreateDatasetVersionPayload): Observable<DatasetVersion> {
    return this.api
      .post<DatasetVersion>(`/datasets/${projectId}/versions`, payload)
      .pipe(map((res) => res.data!));
  }

  getVersionDetail(projectId: string, versionId: string): Observable<DatasetDetail> {
    return this.api
      .get<DatasetDetail>(`/datasets/${projectId}/versions/${versionId}`)
      .pipe(map((res) => res.data!));
  }

  exportVersion(projectId: string, versionId: string, format: 'json' | 'coco'): Observable<unknown> {
    return this.api
      .get<unknown>(`/datasets/${projectId}/versions/${versionId}/export`, { format })
      .pipe(map((res) => res.data));
  }

  exportVersionZip(projectId: string, versionId: string): Observable<Blob> {
    return this.api.getBlob(`/datasets/${projectId}/versions/${versionId}/export`, { format: 'yolo' });
  }

  deleteVersion(projectId: string, versionId: string): Observable<void> {
    return this.api.delete<void>(`/datasets/${projectId}/versions/${versionId}`).pipe(map(() => undefined));
  }
}
