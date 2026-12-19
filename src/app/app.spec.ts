import { TestBed } from '@angular/core/testing';
import { MsalService } from '@azure/msal-angular';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        {
          provide: MsalService,
          useValue: { handleRedirectObservable: () => ({ subscribe: () => {} }) },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
