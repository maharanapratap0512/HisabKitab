import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HTTP_INTERCEPTORS } from '@angular/common/http';
import { SutramStudioComponent } from './sutram-studio.component';
import { SutramExcelModule, SUTRAM_EXCEL_API_BASE } from 'ng-sutramui-excel';
import { ApiService } from 'src/app/services/api.service';
import { SutramOriginInterceptor, resolveSutramBackendOrigin } from './sutram-origin.interceptor';

export function sutramExcelApiBaseFactory(api: ApiService): string {
  return `${resolveSutramBackendOrigin(api)}/_sutram/excel`;
}

@NgModule({
  declarations: [
    SutramStudioComponent
  ],
  imports: [
    CommonModule,
    SutramExcelModule
  ],
  providers: [
    {
      provide: SUTRAM_EXCEL_API_BASE,
      useFactory: sutramExcelApiBaseFactory,
      deps: [ApiService]
    },
    {
      provide: HTTP_INTERCEPTORS,
      useClass: SutramOriginInterceptor,
      multi: true
    }
  ],
  exports: [
    SutramStudioComponent
  ]
})
export class SutramStudioModule { }
