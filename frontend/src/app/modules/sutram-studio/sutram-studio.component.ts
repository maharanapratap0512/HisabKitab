import { AfterViewInit, Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { SutramExcelStudioComponent } from 'ng-sutramui-excel';
import { ApiService } from 'src/app/services/api.service';
import { AuthService } from 'src/app/services/auth.service';
import { resolveSutramBackendOrigin } from './sutram-origin.interceptor';

@Component({
  selector: 'app-sutram-studio',
  templateUrl: './sutram-studio.component.html',
  styleUrls: ['./sutram-studio.component.scss']
})
export class SutramStudioComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild(SutramExcelStudioComponent) studio?: SutramExcelStudioComponent;

  rawStudioUrl: string = '/_sutram/excel';
  selectedTable: string = '';

  private prevDarkMode: boolean = false;
  private prevDarkTheme: boolean = false;
  private prevDataTheme: string | null = null;

  constructor(
    private api: ApiService,
    public auth: AuthService
  ) {}

  get isDarkMode(): boolean {
    return Boolean(this.auth?.webUser?.settings?.darkMode);
  }

  ngOnInit(): void {
    this.prevDarkMode = document.body.classList.contains('dark-mode');
    this.prevDarkTheme = document.body.classList.contains('dark-theme');
    this.prevDataTheme = document.body.getAttribute('data-theme');
    document.body.classList.add('hk-sutram-studio-active');

    this.rawStudioUrl = `${resolveSutramBackendOrigin(this.api)}/_sutram/excel`;
  }

  ngAfterViewInit(): void {
    const s: any = this.studio;
    if (s) {
      // Disable New Table / Schema designer actions in HisabKitab UI
      s.openCreateTable = () => {};
      s.openEditTable = () => {};
      s.confirmDeleteTable = () => {};
    }
  }

  ngOnDestroy(): void {
    document.body.classList.remove('hk-sutram-studio-active');
    if (!this.prevDarkMode) document.body.classList.remove('dark-mode');
    if (!this.prevDarkTheme) document.body.classList.remove('dark-theme');
    if (this.prevDataTheme !== null) {
      document.body.setAttribute('data-theme', this.prevDataTheme);
    } else {
      document.body.removeAttribute('data-theme');
    }
  }
}
