import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

export interface QuietHours {
  start: string | null;
  end: string | null;
}

@Injectable({ providedIn: 'root' })
export class QuietHoursService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/account/quiet-hours`;

  load(): Promise<QuietHours> {
    return firstValueFrom(this.http.get<QuietHours>(this.url));
  }

  save(hours: QuietHours): Promise<QuietHours> {
    return firstValueFrom(this.http.put<QuietHours>(this.url, hours));
  }
}
